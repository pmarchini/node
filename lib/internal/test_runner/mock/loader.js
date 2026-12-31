'use strict';
const {
  ArrayPrototypeIncludes,
  ArrayPrototypePop,
  ArrayPrototypePush,
  ArrayPrototypeSlice,
  JSONStringify,
  SafeMap,
  SafeSet,
} = primordials;

const kMockSearchParam = 'node-test-mock';
const kBadExportsMessage = 'Cannot create mock because named exports ' +
  'cannot be applied to the provided default export.';
const kBadExportsMessageSource = JSONStringify(kBadExportsMessage);

const { URL, URLParse } = require('internal/url');
const { kEmptyObject } = require('internal/util');
let debug = require('internal/util/debuglog').debuglog('test_runner', (fn) => {
  debug = fn;
});

const mocks = new SafeMap();
const moduleImporters = new SafeMap();

// Paths of the test files that run in this process because test isolation is
// disabled. Only the first one is loaded as the main module.
const testFilesInProcess = new SafeSet();

/**
 * Record that `importerURL` imported or required the module at `url`.
 * @param {string} url Resolved URL of the imported module.
 * @param {string} importerURL URL of the importing module.
 */
function addImporter(url, importerURL) {
  const importers = moduleImporters.get(url);
  if (importers === undefined) {
    moduleImporters.set(url, new SafeSet([importerURL]));
  } else {
    importers.add(importerURL);
  }
}

/**
 * Collect the modules to reset because they depend on the mocked module by a
 * path that avoids running modules. Those are never reset, so nothing has to be
 * reset only because it imports them.
 * @param {string[]} urls Resolved URLs of the mocked module. They are only
 *   dependents themselves if they depend on another module that is reset, for
 *   example in a circular dependency.
 * @param {(url: string) => boolean} isRunning Whether a module is still running
 *   and cannot be reset.
 * @returns {SafeSet} The set of importer URLs.
 */
function collectMockDependents(urls, isRunning) {
  const dependents = new SafeSet();
  const queue = ArrayPrototypeSlice(urls);

  while (queue.length > 0) {
    const current = ArrayPrototypePop(queue);
    const importers = moduleImporters.get(current);

    if (importers === undefined) {
      continue;
    }

    const isReset = dependents.has(current);
    for (const importer of importers) {
      if (!isReset && ArrayPrototypeIncludes(urls, importer)) {
        continue;
      }

      if (!dependents.has(importer) && !isRunning(importer)) {
        dependents.add(importer);
        ArrayPrototypePush(queue, importer);
      }
    }
  }

  return dependents;
}

function resolve(specifier, context, nextResolve) {
  debug('resolve hook entry, specifier = "%s", context = %o', specifier, context);

  // Only the CommonJS loader resolves without import attributes. It does so for
  // both require() and require.resolve(), which does not load anything, so
  // cjsMockModuleLoad() records the importers for require() instead. An import
  // has its own attributes object, even if it is empty. mock.module() and
  // import.meta.resolve() use the shared empty object, and do not import
  // anything.
  const { importAttributes, parentURL } = context;
  const isImporting = importAttributes !== undefined && importAttributes !== kEmptyObject;

  const nextResolveResult = nextResolve(specifier, context);
  const mockSpecifier = nextResolveResult.url;

  if (isImporting && parentURL !== undefined) {
    addImporter(mockSpecifier, parentURL);
  }

  const mock = mocks.get(mockSpecifier);
  debug('resolve hook, specifier = "%s", mock = %o', specifier, mock);

  if (mock?.active !== true) {
    return nextResolveResult;
  }

  const url = new URL(mockSpecifier);
  url.searchParams.set(kMockSearchParam, mock.localVersion);

  if (!mock.cache) {
    // With ESM, we can't remove modules from the cache. Bump the module's
    // version instead so that the next import will be uncached.
    mock.localVersion++;
  }

  const { href } = url;
  debug('resolve hook finished, url = "%s"', href);
  return { __proto__: null, url: href, format: nextResolveResult.format };
}

function load(url, context, nextLoad) {
  debug('load hook entry, url = "%s", context = %o', url, context);

  const parsedURL = URLParse(url);
  if (parsedURL) {
    parsedURL.searchParams.delete(kMockSearchParam);
  }

  const baseURL = parsedURL ? parsedURL.href : url;
  const mock = mocks.get(baseURL);

  const original = nextLoad(url, context);
  debug('load hook, mock = %o', mock);
  if (mock?.active !== true) {
    return original;
  }

  // Treat builtins as commonjs because customization hooks do not allow a
  // core module to be replaced.
  // Also collapse 'commonjs-sync' to 'commonjs'.
  let format = original.format;
  switch (original.format) {
    case 'builtin': // Deliberate fallthrough
    case 'commonjs-sync':
      format = 'commonjs';
      break;
    case 'json':
      format = 'module';
      break;
  }

  const result = {
    __proto__: null,
    format,
    shortCircuit: true,
    source: createSourceFromMock(mock, format),
  };

  debug('load hook finished, result = %o', result);
  return result;
}

function createSourceFromMock(mock, format) {
  // Create mock implementation from provided exports.
  const { exportNames, hasDefaultExport, url } = mock;
  const useESM = format === 'module' || format === 'module-typescript';
  const source = `${testImportSource(useESM)}
if (!$__test.mock._mockExports.has(${JSONStringify(url)})) {
  throw new Error(${JSONStringify(`mock exports not found for "${url}"`)});
}

const $__exports = $__test.mock._mockExports.get(${JSONStringify(url)});
${defaultExportSource(useESM, hasDefaultExport)}
${namedExportsSource(useESM, exportNames)}
`;

  return source;
}

function testImportSource(useESM) {
  if (useESM) {
    return "import $__test from 'node:test';";
  }

  return "const $__test = require('node:test');";
}

function defaultExportSource(useESM, hasDefaultExport) {
  if (!hasDefaultExport) {
    return '';
  } else if (useESM) {
    return 'export default $__exports.moduleExports.default;';
  }

  return 'module.exports = $__exports.moduleExports.default;';
}

function namedExportsSource(useESM, exportNames) {
  let source = '';

  if (!useESM && exportNames.length > 0) {
    source += `
if (module.exports === null || typeof module.exports !== 'object') {
  throw new Error(${kBadExportsMessageSource});
}
`;
  }

  for (let i = 0; i < exportNames.length; ++i) {
    const name = exportNames[i];

    if (useESM) {
      source += `export let ${name} = $__exports.moduleExports[${JSONStringify(name)}];\n`;
    } else {
      source += `module.exports[${JSONStringify(name)}] = $__exports.moduleExports[${JSONStringify(name)}];\n`;
    }
  }

  return source;
}

module.exports = {
  addImporter,
  collectMockDependents,
  hooks: { __proto__: null, load, resolve },
  mocks,
  testFilesInProcess,
  constants: {
    __proto__: null,
    kBadExportsMessage,
    kMockSearchParam,
  },
};
