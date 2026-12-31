// Flags: --experimental-test-module-mocks --experimental-require-module
'use strict';
const common = require('../common');
const { isMainThread } = require('worker_threads');

if (!isMainThread) {
  common.skip('registering customization hooks in Workers does not work');
}

const fixtures = require('../common/fixtures');
const tmpdir = require('../common/tmpdir');
const assert = require('node:assert');
const { mkdirSync, unlinkSync, writeFileSync } = require('node:fs');
const { join, relative } = require('node:path');
const { beforeEach, describe, mock, test } = require('node:test');
const { pathToFileURL } = require('node:url');

test('input validation', async (t) => {
  await t.test('throws if specifier is not a string', (t) => {
    assert.throws(() => {
      t.mock.module(5);
    }, { code: 'ERR_INVALID_ARG_TYPE' });
  });

  await t.test('throws if options is not an object', (t) => {
    assert.throws(() => {
      t.mock.module(__filename, null);
    }, { code: 'ERR_INVALID_ARG_TYPE' });
  });

  await t.test('throws if cache is not a boolean', (t) => {
    assert.throws(() => {
      t.mock.module(__filename, { cache: 5 });
    }, { code: 'ERR_INVALID_ARG_TYPE' });
  });

  await t.test('throws if namedExports is not an object', async (t) => {
    assert.throws(() => {
      t.mock.module(__filename, {
        namedExports: null,
      });
    }, { code: 'ERR_INVALID_ARG_TYPE' });
  });

  await t.test('throws if exports is not an object', async (t) => {
    assert.throws(() => {
      t.mock.module(__filename, {
        exports: null,
      });
    }, { code: 'ERR_INVALID_ARG_TYPE' });
  });

  await t.test('throws if exports is used with namedExports', async (t) => {
    assert.throws(() => {
      t.mock.module(__filename, {
        exports: {},
        namedExports: {},
      });
    }, { code: 'ERR_INVALID_ARG_VALUE' });
  });

  await t.test('throws if exports is used with defaultExport', async (t) => {
    assert.throws(() => {
      t.mock.module(__filename, {
        exports: {},
        defaultExport: {},
      });
    }, { code: 'ERR_INVALID_ARG_VALUE' });
  });

  await t.test('throws if exports is used with both legacy options', async (t) => {
    assert.throws(() => {
      t.mock.module(__filename, {
        exports: {},
        namedExports: {},
        defaultExport: {},
      });
    }, { code: 'ERR_INVALID_ARG_VALUE' });
  });
});

test('core module mocking with namedExports option', async (t) => {
  await t.test('does not cache by default', async (t) => {
    const original = require('readline');

    assert.strictEqual(typeof original.cursorTo, 'function');
    assert.strictEqual(original.fn, undefined);

    t.mock.module('readline', {
      namedExports: { fn() { return 42; } },
    });
    const mocked = require('readline');

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, require('readline'));
    assert.notStrictEqual(mocked, require('node:readline'));
    assert.strictEqual(mocked.cursorTo, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require('readline'));
  });

  await t.test('explicitly enables caching', async (t) => {
    const original = require('readline');

    assert.strictEqual(typeof original.cursorTo, 'function');
    assert.strictEqual(original.fn, undefined);

    t.mock.module('readline', {
      namedExports: { fn() { return 42; } },
      cache: true,
    });
    const mocked = require('readline');

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked, require('readline'));
    assert.strictEqual(mocked, require('node:readline'));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require('readline'));
  });

  await t.test('explicitly disables caching', async (t) => {
    const original = require('readline');

    assert.strictEqual(typeof original.cursorTo, 'function');
    assert.strictEqual(original.fn, undefined);

    t.mock.module('readline', {
      namedExports: { fn() { return 42; } },
      cache: false,
    });
    const mocked = require('readline');

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, require('readline'));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require('readline'));
  });

  await t.test('named exports are applied to defaultExport', async (t) => {
    const original = require('readline');

    assert.strictEqual(typeof original.cursorTo, 'function');
    assert.strictEqual(original.val1, undefined);
    assert.strictEqual(original.val2, undefined);

    const defaultExport = { val1: 5, val2: 3 };

    t.mock.module('readline', {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    const mocked = require('readline');

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked.cursorTo, undefined);
    assert.strictEqual(mocked.val1, 'mock value');
    assert.strictEqual(mocked.val2, 3);
    t.mock.reset();
    assert.strictEqual(original, require('readline'));
  });

  await t.test('throws if named exports cannot be applied to defaultExport', async (t) => {
    const fixture = 'readline';
    const original = require(fixture);

    assert.strictEqual(typeof original.cursorTo, 'function');
    assert.strictEqual(original.val1, undefined);

    const defaultExport = null;

    t.mock.module(fixture, {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    assert.throws(() => {
      require(fixture);
    }, /Cannot create mock/);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });
});

test('CJS mocking with namedExports option', async (t) => {
  await t.test('does not cache by default', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const original = require(fixture);

    assert.strictEqual(original.string, 'original cjs string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(pathToFileURL(fixture), {
      namedExports: { fn() { return 42; } },
    });
    const mocked = require(fixture);

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, require(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });

  await t.test('explicitly enables caching', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const original = require(fixture);

    assert.strictEqual(original.string, 'original cjs string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(pathToFileURL(fixture), {
      namedExports: { fn() { return 42; } },
      cache: true,
    });
    const mocked = require(fixture);

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked, require(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });

  await t.test('explicitly disables caching', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const original = require(fixture);

    assert.strictEqual(original.string, 'original cjs string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(pathToFileURL(fixture), {
      namedExports: { fn() { return 42; } },
      cache: false,
    });
    const mocked = require(fixture);

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, require(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });

  await t.test('named exports are applied to defaultExport', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const original = require(fixture);

    assert.strictEqual(original.string, 'original cjs string');
    assert.strictEqual(original.val1, undefined);
    assert.strictEqual(original.val2, undefined);

    const defaultExport = { val1: 5, val2: 3 };

    t.mock.module(pathToFileURL(fixture), {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    const mocked = require(fixture);

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.val1, 'mock value');
    assert.strictEqual(mocked.val2, 3);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });

  await t.test('throws if named exports cannot be applied to defaultExport', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const original = require(fixture);

    assert.strictEqual(original.string, 'original cjs string');
    assert.strictEqual(original.val1, undefined);

    const defaultExport = null;

    t.mock.module(pathToFileURL(fixture), {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    assert.throws(() => {
      require(fixture);
    }, /Cannot create mock/);
    t.mock.reset();
    assert.strictEqual(original, require(fixture));
  });
});

test('ESM mocking with namedExports option', async (t) => {
  await t.test('does not cache by default', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');
    const original = await import(fixture);

    assert.strictEqual(original.string, 'original esm string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(fixture, {
      namedExports: { fn() { return 42; } },
    });
    const mocked = await import(fixture);

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, await import(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, await import(fixture));
  });

  await t.test('explicitly enables caching', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');
    const original = await import(fixture);

    assert.strictEqual(original.string, 'original esm string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(fixture, {
      namedExports: { fn() { return 42; } },
      cache: true,
    });
    const mocked = await import(fixture);

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked, await import(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, await import(fixture));
  });

  await t.test('explicitly disables caching', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');
    const original = await import(fixture);

    assert.strictEqual(original.string, 'original esm string');
    assert.strictEqual(original.fn, undefined);

    t.mock.module(fixture, {
      namedExports: { fn() { return 42; } },
      cache: false,
    });
    const mocked = await import(fixture);

    assert.notStrictEqual(original, mocked);
    assert.notStrictEqual(mocked, await import(fixture));
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.fn(), 42);
    t.mock.reset();
    assert.strictEqual(original, await import(fixture));
  });

  await t.test('named exports are not applied to defaultExport', async (t) => {
    const fixturePath = fixtures.path('module-mocking', 'basic-esm.mjs');
    const fixture = pathToFileURL(fixturePath);
    const original = await import(fixture);

    assert.strictEqual(original.string, 'original esm string');
    assert.strictEqual(original.val1, undefined);
    assert.strictEqual(original.val2, undefined);

    const defaultExport = 'mock default';

    t.mock.module(fixture, {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    const mocked = await import(fixture);

    assert.notStrictEqual(original, mocked);
    assert.strictEqual(mocked.string, undefined);
    assert.strictEqual(mocked.default, 'mock default');
    assert.strictEqual(mocked.val1, 'mock value');
    t.mock.reset();
    common.expectRequiredModule(require(fixturePath), original);
  });

  await t.test('throws if named exports cannot be applied to defaultExport as CJS', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'basic-cjs.js');
    const original = await import(fixture);

    assert.strictEqual(original.default.string, 'original cjs string');
    assert.strictEqual(original.default.val1, undefined);

    const defaultExport = null;

    t.mock.module(fixture, {
      defaultExport,
      namedExports: { val1: 'mock value' },
    });
    await assert.rejects(async () => {
      await import(fixture);
    }, { message: /^Cannot create mock/ });

    t.mock.reset();
    assert.strictEqual(original, await import(fixture));
  });
});

test('JSON mocking', async (t) => {
  await t.test('with defaultExport', async (t) => {
    const fixturePath = fixtures.path('module-mocking', 'basic.json');
    const fixture = pathToFileURL(fixturePath);
    const { default: original } = await import(fixture, { with: { type: 'json' } });

    assert.deepStrictEqual(original, { foo: 'bar' });

    const defaultExport = { qux: 'zed' };

    t.mock.module(fixture, { defaultExport });

    const { default: mocked } = await import(fixture, { with: { type: 'json' } });

    assert.deepStrictEqual(mocked, defaultExport);
  });

  await t.test('throws without appropriate import attributes', async (t) => {
    const fixturePath = fixtures.path('module-mocking', 'basic.json');
    const fixture = pathToFileURL(fixturePath);

    const defaultExport = { qux: 'zed' };
    t.mock.module(fixture, { defaultExport });

    await assert.rejects(() => import(fixture), /import attribute/);
  });
});

test('modules cannot be mocked multiple times at once', async (t) => {
  await t.test('CJS', async (t) => {
    const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
    const fixtureURL = pathToFileURL(fixture).href;

    t.mock.module(fixtureURL, {
      namedExports: { fn() { return 42; } },
    });

    assert.throws(() => {
      t.mock.module(fixtureURL, {
        namedExports: { fn() { return 55; } },
      });
    }, {
      code: 'ERR_INVALID_STATE',
      message: /The module is already mocked/,
    });

    const mocked = require(fixture);

    assert.strictEqual(mocked.fn(), 42);
  });

  await t.test('ESM', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs').href;

    t.mock.module(fixture, {
      namedExports: { fn() { return 42; } },
    });

    assert.throws(() => {
      t.mock.module(fixture, {
        namedExports: { fn() { return 55; } },
      });
    }, {
      code: 'ERR_INVALID_STATE',
      message: /The module is already mocked/,
    });

    const mocked = await import(fixture);

    assert.strictEqual(mocked.fn(), 42);
  });

  await t.test('Importing a Windows path should fail', { skip: !common.isWindows }, async (t) => {
    const fixture = fixtures.path('module-mocking', 'wrong-path.js');
    t.mock.module(fixture, { namedExports: { fn() { return 42; } } });
    await assert.rejects(import(fixture), { code: 'ERR_UNSUPPORTED_ESM_URL_SCHEME' });
  });

  await t.test('Importing a module with a quote in its URL should work', async (t) => {
    const fixture = fixtures.fileURL('module-mocking', 'don\'t-open.mjs');
    t.mock.module(fixture, { namedExports: { fn() { return 42; } } });

    const mocked = await import(fixture);

    assert.strictEqual(mocked.fn(), 42);
  });
});

test('mocks are automatically restored', async (t) => {
  const cjsFixture = fixtures.path('module-mocking', 'basic-cjs.js');
  const esmFixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');

  await t.test('CJS', async (t) => {
    t.mock.module(pathToFileURL(cjsFixture), {
      namedExports: { fn() { return 42; } },
    });

    const mocked = require(cjsFixture);

    assert.strictEqual(mocked.fn(), 42);
  });

  await t.test('ESM', async (t) => {
    t.mock.module(esmFixture, {
      namedExports: { fn() { return 43; } },
    });

    const mocked = await import(esmFixture);

    assert.strictEqual(mocked.fn(), 43);
  });

  const cjsMock = require(cjsFixture);
  const esmMock = await import(esmFixture);

  assert.strictEqual(cjsMock.string, 'original cjs string');
  assert.strictEqual(cjsMock.fn, undefined);
  assert.strictEqual(esmMock.string, 'original esm string');
  assert.strictEqual(esmMock.fn, undefined);
});

test('mocks can be restored independently', async (t) => {
  const cjsFixture = fixtures.path('module-mocking', 'basic-cjs.js');
  const esmFixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');

  const cjsMock = t.mock.module(pathToFileURL(cjsFixture), {
    namedExports: { fn() { return 42; } },
  });

  const esmMock = t.mock.module(esmFixture, {
    namedExports: { fn() { return 43; } },
  });

  let cjsImpl = require(cjsFixture);
  let esmImpl = await import(esmFixture);

  assert.strictEqual(cjsImpl.fn(), 42);
  assert.strictEqual(esmImpl.fn(), 43);

  cjsMock.restore();
  cjsImpl = require(cjsFixture);

  assert.strictEqual(cjsImpl.fn, undefined);
  assert.strictEqual(esmImpl.fn(), 43);

  esmMock.restore();
  esmImpl = await import(esmFixture);

  assert.strictEqual(cjsImpl.fn, undefined);
  assert.strictEqual(esmImpl.fn, undefined);
});

// Refs https://github.com/nodejs/node/issues/59163
test('re-mocking a dependency resets consumers imported in earlier tests', async (t) => {
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumer = fixtures.fileURL('module-mocking', 'reset-consumer.mjs');
  const nestedConsumer = fixtures.fileURL('module-mocking', 'reset-nested-consumer.mjs');

  await t.test('direct consumer uses the first mock', async (t) => {
    const mockDependency = t.mock.fn(() => 'first mock');
    t.mock.module(dependency, { defaultExport: mockDependency });

    const { default: consume } = await import(consumer);

    assert.strictEqual(consume(), 'first mock');
    assert.strictEqual(mockDependency.mock.callCount(), 1);
  });

  await t.test('direct consumer uses the second mock', async (t) => {
    const mockDependency = t.mock.fn(() => 'second mock');
    t.mock.module(dependency, { defaultExport: mockDependency });

    const { default: consume } = await import(consumer);

    assert.strictEqual(consume(), 'second mock');
    assert.strictEqual(mockDependency.mock.callCount(), 1);
  });

  await t.test('transitive consumer uses a fresh mock', async (t) => {
    const mockDependency = t.mock.fn(() => 'third mock');
    t.mock.module(dependency, { defaultExport: mockDependency });

    const { default: consume } = await import(nestedConsumer);

    assert.strictEqual(consume(), 'third mock');
    assert.strictEqual(mockDependency.mock.callCount(), 1);
  });

  // After all mocks are restored, the consumers see the original dependency.
  assert.strictEqual((await import(consumer)).default(), 'original dependency');
  assert.strictEqual((await import(nestedConsumer)).default(), 'original dependency');
});

test('re-mocking a dependency refreshes every importer', async (t) => {
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumerA = fixtures.fileURL('module-mocking', 'reset-consumer.mjs');
  const consumerB = fixtures.fileURL('module-mocking', 'reset-consumer-b.mjs');

  await t.test('first mock reaches both importers', async (t) => {
    t.mock.module(dependency, { exports: { default: () => 'first' } });

    assert.strictEqual((await import(consumerA)).default(), 'first');
    assert.strictEqual((await import(consumerB)).default(), 'first');
  });

  await t.test('second mock reaches both importers', async (t) => {
    t.mock.module(dependency, { exports: { default: () => 'second' } });

    assert.strictEqual((await import(consumerA)).default(), 'second');
    assert.strictEqual((await import(consumerB)).default(), 'second');
  });
});

test('restoring a mock re-exposes the original module', async (t) => {
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumer = fixtures.fileURL('module-mocking', 'reset-consumer.mjs');

  const mocked = t.mock.module(dependency, { exports: { default: () => 'mocked' } });
  assert.strictEqual((await import(consumer)).default(), 'mocked');

  mocked.restore();
  assert.strictEqual((await import(consumer)).default(), 'original dependency');
});

// Refs https://github.com/nodejs/node/issues/59163
test('mocking a dependency refreshes consumers imported without a mock', async (t) => {
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumer = fixtures.fileURL('module-mocking', 'reset-consumer.mjs');

  t.mock.module(dependency, { exports: { default: () => 'warm up' } });
  t.mock.reset();

  await t.test('reads the original when unmocked', async (t) => {
    assert.strictEqual((await import(consumer)).default(), 'original dependency');
  });

  await t.test('reads the mock installed afterwards', async (t) => {
    t.mock.module(dependency, { exports: { default: () => 'installed later' } });
    assert.strictEqual((await import(consumer)).default(), 'installed later');
  });
});

test('re-mocking a dependency resets CommonJS consumers required in earlier tests', async (t) => {
  const dependency = fixtures.path('module-mocking', 'reset-dependency.cjs');
  const consumer = fixtures.path('module-mocking', 'reset-consumer.cjs');

  await t.test('consumer uses the first mock', (t) => {
    t.mock.module(dependency, { exports: { default: () => 'first mock' } });

    assert.strictEqual(require(consumer)(), 'first mock');
  });

  await t.test('consumer uses the second mock', (t) => {
    t.mock.module(dependency, { exports: { default: () => 'second mock' } });

    assert.strictEqual(require(consumer)(), 'second mock');
  });

  assert.strictEqual(require(consumer)(), 'original dependency');
});

test('mocking a core module resets its CommonJS consumers', (t) => {
  tmpdir.refresh();
  const consumer = tmpdir.resolve('core-module-consumer.cjs');
  writeFileSync(consumer, 'module.exports = require("node:readline").fn;');
  const firstMock = t.mock.module('node:readline', { exports: { fn: 'first' } });
  assert.strictEqual(require(consumer), 'first');
  firstMock.restore();
  assert.strictEqual(require(consumer), undefined);

  t.mock.module('node:readline', { exports: { fn: 'second' } });

  assert.strictEqual(require(consumer), 'second');
});

test('mocking a CommonJS dependency resets every consumer in the same directory', (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('dependency.cjs');
  const consumers = [tmpdir.resolve('consumer-a.cjs'), tmpdir.resolve('consumer-b.cjs')];
  writeFileSync(dependency, 'module.exports = "original";');
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  for (const consumer of consumers) {
    writeFileSync(consumer, 'module.exports = require("./dependency.cjs");');
    assert.strictEqual(require(consumer), 'original');
  }

  t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.deepStrictEqual(consumers.map((consumer) => require(consumer)), ['mocked', 'mocked']);
});

test('mocking a dual package resets its CommonJS consumers', (t) => {
  tmpdir.refresh();
  const packageDir = tmpdir.resolve('node_modules', 'dual');
  const consumer = tmpdir.resolve('consumer.cjs');
  const mocker = tmpdir.resolve('mocker.cjs');
  mkdirSync(packageDir, { recursive: true });
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify({
    name: 'dual',
    exports: { import: './index.mjs', require: './index.cjs' },
  }));
  writeFileSync(join(packageDir, 'index.mjs'), 'export default "original";');
  writeFileSync(join(packageDir, 'index.cjs'), 'module.exports = "original";');
  writeFileSync(consumer, 'module.exports = require("dual");');
  writeFileSync(mocker, `
    module.exports = (mock) => mock.module('dual', { exports: { default: 'mocked' } });
  `);
  require(mocker)(t.mock).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual(require(consumer), 'original');

  const mocked = require(mocker)(t.mock);
  assert.strictEqual(require(consumer), 'mocked');

  mocked.restore();
  assert.strictEqual(require(consumer), 'original');
});

test('a CommonJS file that mocks a module it never requires is not evaluated again', () => {
  tmpdir.refresh();
  const setup = tmpdir.resolve('setup.cjs');
  const consumer = tmpdir.resolve('setup-consumer.cjs');
  writeFileSync(tmpdir.resolve('setup-dependency.cjs'), 'module.exports = "original";');
  writeFileSync(setup, `
    const { mock } = require('node:test');
    module.exports = mock.module('./setup-dependency.cjs', { exports: { default: 'mocked' } });
  `);
  writeFileSync(consumer, 'module.exports = require("./setup.cjs");');

  const mocked = require(setup);

  assert.strictEqual(require(consumer), mocked);
  mocked.restore();
  assert.strictEqual(require(setup), mocked);
});

test('an ES module that mocks a module it never imports is not evaluated again', async () => {
  tmpdir.refresh();
  const setup = pathToFileURL(tmpdir.resolve('setup.mjs'));
  const consumer = pathToFileURL(tmpdir.resolve('setup-consumer.mjs'));
  writeFileSync(tmpdir.resolve('setup-dependency.mjs'), 'export default "original";');
  writeFileSync(setup, `
    import { mock } from 'node:test';
    export default mock.module('./setup-dependency.mjs', { exports: { default: 'mocked' } });
  `);
  writeFileSync(consumer, 'export { default } from "./setup.mjs";');

  const { default: mocked } = await import(setup);

  assert.strictEqual((await import(consumer)).default, mocked);
  mocked.restore();
  assert.strictEqual((await import(setup)).default, mocked);
});

test('a file that mocks a module it also requires is reset', (t) => {
  tmpdir.refresh();
  const helper = tmpdir.resolve('helper.cjs');
  writeFileSync(tmpdir.resolve('helper-dependency.cjs'), 'module.exports = "original";');
  writeFileSync(helper, `
    exports.dependency = require('./helper-dependency.cjs');
    exports.mockDependency = (mock) => {
      mock.module('./helper-dependency.cjs', { exports: { default: 'mocked' } });
    };
  `);
  t.mock.module(helper).restore(); // Importers are recorded from the first mock on.
  const { dependency, mockDependency } = require(helper);
  assert.strictEqual(dependency, 'original');

  mockDependency(t.mock);

  assert.strictEqual(require(helper).dependency, 'mocked');
});

test('mocking a module does not reset a file that only resolves it', (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('resolver-dependency.cjs');
  const resolver = tmpdir.resolve('resolver.cjs');
  writeFileSync(dependency, 'module.exports = "original";');
  writeFileSync(resolver, 'exports.path = require.resolve("./resolver-dependency.cjs");');
  t.mock.module(dependency).restore(); // Resolutions are observed from the first mock on.
  const original = require(resolver);

  t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.strictEqual(require(resolver), original);
});

test('mocking a module does not reset an ES module that only resolves it', async (t) => {
  tmpdir.refresh();
  const dependency = pathToFileURL(tmpdir.resolve('resolver-dependency.mjs'));
  const resolver = pathToFileURL(tmpdir.resolve('resolver.mjs'));
  writeFileSync(dependency, 'export default "original";');
  writeFileSync(resolver, 'export const url = import.meta.resolve("./resolver-dependency.mjs");');
  t.mock.module(dependency).restore(); // Resolutions are observed from the first mock on.
  const original = await import(resolver);

  t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.strictEqual(await import(resolver), original);
});

test('mocking a module resets an ES module that both resolves and imports it', async (t) => {
  tmpdir.refresh();
  const dependency = pathToFileURL(tmpdir.resolve('importer-dependency.mjs'));
  const importer = pathToFileURL(tmpdir.resolve('importer.mjs'));
  writeFileSync(dependency, 'export default "original";');
  writeFileSync(importer, `
    export const url = import.meta.resolve("./importer-dependency.mjs");
    export const { default: value } = await import(url);
  `);
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual((await import(importer)).value, 'original');

  t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.strictEqual((await import(importer)).value, 'mocked');
});

test('a Module._load() wrapper installed before node:test can still change the request', async () => {
  tmpdir.refresh();
  const preload = tmpdir.resolve('preload.cjs');
  const main = tmpdir.resolve('main.cjs');
  writeFileSync(tmpdir.resolve('db.cjs'), 'module.exports = "real";');
  writeFileSync(tmpdir.resolve('db.stub.cjs'), 'module.exports = "stub";');
  writeFileSync(tmpdir.resolve('unrelated.cjs'), '');
  writeFileSync(preload, `
    const Module = require('node:module');
    const { _load } = Module;
    Module._load = function(request, ...args) {
      return _load.call(this, request === './db.cjs' ? './db.stub.cjs' : request, ...args);
    };
  `);
  writeFileSync(main, `
    const { mock } = require('node:test');
    mock.module('./unrelated.cjs');
    console.log(require('./db.cjs'));
  `);

  const { code, stdout, stderr } = await common.spawnPromisified(
    process.execPath, ['--require', preload, ...process.execArgv, main]);

  assert.strictEqual(code, 0, stderr);
  assert.strictEqual(stdout.trim(), 'stub');
});

test('restoring a module that was reset as a consumer keeps its instance', async (t) => {
  const dependency = fixtures.path('module-mocking', 'reset-dependency.cjs');
  const consumer = fixtures.path('module-mocking', 'reset-consumer.cjs');
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  require(consumer);
  t.mock.module(dependency).restore(); // Resets the consumer.
  const original = require(consumer);
  const originalNamespace = await import(pathToFileURL(consumer));

  t.mock.module(consumer).restore();

  assert.strictEqual(require(consumer), original);
  assert.strictEqual(await import(pathToFileURL(consumer)), originalNamespace);
});

test('restoring a module in a circular dependency resets every CommonJS module in it', (t) => {
  tmpdir.refresh();
  const cycleA = tmpdir.resolve('cycle-a.cjs');
  const cycleB = tmpdir.resolve('cycle-b.cjs');
  writeFileSync(cycleA, 'exports.b = require("./cycle-b.cjs");');
  writeFileSync(cycleB, 'exports.a = require("./cycle-a.cjs");');
  t.mock.module(cycleA).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual(require(cycleA).b, require(cycleB));

  const mocked = t.mock.module(cycleA, { exports: { default: 'mocked' } });
  assert.strictEqual(require(cycleB).a, 'mocked');
  mocked.restore();

  assert.strictEqual(require(cycleA).b, require(cycleB));
  assert.strictEqual(require(cycleB).a, require(cycleA));
});

test('restoring a module in a circular dependency resets every ES module in it', async (t) => {
  tmpdir.refresh();
  const cycleA = pathToFileURL(tmpdir.resolve('cycle-a.mjs'));
  const cycleB = pathToFileURL(tmpdir.resolve('cycle-b.mjs'));
  writeFileSync(cycleA, 'export * as b from "./cycle-b.mjs"; export default "original";');
  writeFileSync(cycleB, 'export * as a from "./cycle-a.mjs";');
  t.mock.module(cycleA).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual((await import(cycleA)).b, await import(cycleB));

  const mocked = t.mock.module(cycleA, { exports: { default: 'mocked' } });
  assert.strictEqual((await import(cycleB)).a.default, 'mocked');
  mocked.restore();

  assert.strictEqual((await import(cycleA)).b, await import(cycleB));
  assert.strictEqual((await import(cycleB)).a, await import(cycleA));
});

test('restoring a module that imports the running test file keeps its instance', (t) => {
  tmpdir.refresh();
  const helper = tmpdir.resolve('test-file-helper.cjs');
  writeFileSync(helper, `exports.testFile = require(${JSON.stringify(__filename)});`);
  t.mock.module(helper).restore(); // Importers are recorded from the first mock on.
  const original = require(helper);

  t.mock.module(helper).restore();

  assert.strictEqual(require(helper), original);
});

test('restoring a module that imports the running test file indirectly keeps every instance', (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('indirect-dependency.cjs');
  const helper = tmpdir.resolve('indirect-helper.cjs');
  writeFileSync(dependency, 'exports.helper = require("./indirect-helper.cjs");');
  writeFileSync(helper, `exports.testFile = require(${JSON.stringify(__filename)});`);
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  const original = require(dependency);
  const originalHelper = require(helper);

  t.mock.module(dependency).restore();

  assert.strictEqual(require(dependency), original);
  assert.strictEqual(require(helper), originalHelper);
});

test('mocking a dependency resets a consumer that also imports the running test file', (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('shared-dependency.cjs');
  const consumer = tmpdir.resolve('shared-consumer.cjs');
  writeFileSync(dependency, 'module.exports = "original";');
  writeFileSync(consumer, `
    exports.testFile = require(${JSON.stringify(__filename)});
    exports.dependency = require('./shared-dependency.cjs');
  `);
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  require(dependency);
  assert.strictEqual(require(consumer).dependency, 'original');

  t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.strictEqual(require(consumer).dependency, 'mocked');
});

test('restoring a dual package keeps the instance of an ES module wrapper', async (t) => {
  tmpdir.refresh();
  const packageDir = tmpdir.resolve('node_modules', 'wrapper');
  const consumer = pathToFileURL(tmpdir.resolve('consumer.mjs'));
  mkdirSync(packageDir, { recursive: true });
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify({
    name: 'wrapper',
    exports: { import: './index.mjs', require: './index.cjs' },
  }));
  writeFileSync(join(packageDir, 'index.mjs'), 'export { default } from "./index.cjs";');
  writeFileSync(join(packageDir, 'index.cjs'), 'module.exports = {};');
  writeFileSync(consumer, `
    export * as wrapper from 'wrapper';
    export const mockWrapper = (mock) => mock.module('wrapper');
  `);
  t.mock.module('node:readline').restore(); // Importers are recorded from the first mock on.
  const { mockWrapper, wrapper } = await import(consumer);

  mockWrapper(t.mock).restore();

  assert.strictEqual((await import(consumer)).wrapper, wrapper);
});

test('restoring a module resets it if its dependency was mocked in the meantime', async (t) => {
  const dependency = fixtures.path('module-mocking', 'reset-dependency.cjs');
  const consumer = fixtures.path('module-mocking', 'reset-consumer.cjs');
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual(require(consumer)(), 'original dependency');
  assert.strictEqual((await import(pathToFileURL(consumer))).default(), 'original dependency');

  const mockedConsumer = t.mock.module(consumer);
  t.mock.module(dependency, { exports: { default: () => 'mocked' } });
  mockedConsumer.restore();

  assert.strictEqual(require(consumer)(), 'mocked');
  assert.strictEqual((await import(pathToFileURL(consumer))).default(), 'mocked');
});

test('mocking a dependency keeps the cached mock of its consumer', async (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('cached-dependency.cjs');
  const consumer = tmpdir.resolve('cached-consumer.cjs');
  const nestedConsumer = tmpdir.resolve('cached-nested-consumer.cjs');
  writeFileSync(dependency, 'module.exports = "original";');
  writeFileSync(consumer, 'exports.dependency = require("./cached-dependency.cjs");');
  writeFileSync(nestedConsumer, 'exports.consumer = require("./cached-consumer.cjs");');
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  assert.strictEqual(require(nestedConsumer).consumer.dependency, 'original');
  const mockedConsumer = t.mock.module(consumer, { cache: true, exports: { fn() {} } });
  const cachedMock = require(consumer);
  const cachedNamespace = await import(pathToFileURL(consumer));
  const cachedNestedConsumer = require(nestedConsumer);

  const mockedDependency = t.mock.module(dependency, { exports: { default: 'mocked' } });

  assert.strictEqual(require(consumer), cachedMock);
  assert.strictEqual(await import(pathToFileURL(consumer)), cachedNamespace);
  assert.notStrictEqual(require(nestedConsumer), cachedNestedConsumer);

  mockedDependency.restore();
  assert.strictEqual(require(consumer), cachedMock);
  assert.strictEqual(await import(pathToFileURL(consumer)), cachedNamespace);

  mockedConsumer.restore();
  assert.strictEqual(require(consumer).dependency, 'original');
  t.mock.module(dependency, { exports: { default: 'mocked again' } });
  assert.strictEqual(require(consumer).dependency, 'mocked again');
  assert.strictEqual((await import(pathToFileURL(consumer))).default.dependency, 'mocked again');
});

test('mocking a dependency of the main module keeps it in require.cache', (t) => {
  const dependency = fixtures.path('module-mocking', 'reset-dependency.cjs');
  require(dependency);

  t.mock.module(dependency, { exports: { default: () => 'mocked' } });

  assert.strictEqual(require.cache[__filename], module);
});

test('restoring a mock works after a consumer was deleted from disk', async (t) => {
  tmpdir.refresh();
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumer = tmpdir.resolve('deleted-consumer.mjs');
  writeFileSync(consumer, `export { default } from ${JSON.stringify(dependency)};`);
  const mocked = t.mock.module(dependency, { exports: { default: () => 'mocked' } });
  assert.strictEqual((await import(pathToFileURL(consumer))).default(), 'mocked');
  unlinkSync(consumer);

  mocked.restore();

  assert.strictEqual((await import(dependency)).default(), 'original dependency');
});

describe('re-mocking named exports between tests', () => {
  const dependency = fixtures.fileURL('module-mocking', 'reset-named-dependency.mjs');
  const consumer = fixtures.fileURL('module-mocking', 'reset-named-consumer.mjs');

  beforeEach(() => {
    mock.restoreAll();
  });

  test('first test observes its own mock', async (t) => {
    const readValue = t.mock.fn(() => 'first');
    t.mock.module(dependency, { exports: { readValue } });

    const { run } = await import(consumer);

    assert.strictEqual(run(), 'first');
    assert.strictEqual(readValue.mock.callCount(), 1);
  });

  test('second test observes its own mock', async (t) => {
    const readValue = t.mock.fn(() => 'second');
    t.mock.module(dependency, { exports: { readValue } });

    const { run } = await import(consumer);

    assert.strictEqual(run(), 'second');
    assert.strictEqual(readValue.mock.callCount(), 1);
  });
});

async function assertCoreModuleMockWorksInBothModuleSystems(t, specifier, options) {
  const coreMock = t.mock.module(specifier, options);

  let esmImpl = await import(specifier);
  let cjsImpl = require(specifier);

  assert.strictEqual(esmImpl.fn(), 42);
  assert.strictEqual(cjsImpl.fn(), 42);

  coreMock.restore();
  esmImpl = await import(specifier);
  cjsImpl = require(specifier);

  assert.strictEqual(typeof esmImpl.cursorTo, 'function');
  assert.strictEqual(typeof cjsImpl.cursorTo, 'function');
}

test('core module mocks can be used by both module systems', async (t) => {
  await assertCoreModuleMockWorksInBothModuleSystems(t, 'readline', {
    namedExports: { fn() { return 42; } },
  });
});

test('node:- core module mocks can be used by both module systems', async (t) => {
  await assertCoreModuleMockWorksInBothModuleSystems(t, 'node:readline', {
    namedExports: { fn() { return 42; } },
  });
});

test('CJS mocks can be used by both module systems', async (t) => {
  const cjsFixture = fixtures.path('module-mocking', 'basic-cjs.js');
  const cjsFixtureURL = pathToFileURL(cjsFixture);
  const cjsMock = t.mock.module(cjsFixtureURL, {
    namedExports: { fn() { return 42; } },
  });
  let esmImpl = await import(cjsFixtureURL);
  let cjsImpl = require(cjsFixture);

  assert.strictEqual(esmImpl.fn(), 42);
  assert.strictEqual(cjsImpl.fn(), 42);

  cjsMock.restore();

  esmImpl = await import(cjsFixtureURL);
  cjsImpl = require(cjsFixture);

  assert.strictEqual(esmImpl.default.string, 'original cjs string');
  assert.strictEqual(cjsImpl.string, 'original cjs string');
});

test('relative paths can be used by both module systems', async (t) => {
  const fixture = relative(
    __dirname, fixtures.path('module-mocking', 'basic-esm.mjs')
  ).replaceAll('\\', '/');
  const mock = t.mock.module(fixture, {
    namedExports: { fn() { return 42; } },
  });
  let cjsImpl = require(fixture);
  let esmImpl = await import(fixture);

  assert.strictEqual(cjsImpl.fn(), 42);
  assert.strictEqual(esmImpl.fn(), 42);

  mock.restore();
  cjsImpl = require(fixture);
  esmImpl = await import(fixture);

  assert.strictEqual(esmImpl.string, 'original esm string');
  assert.strictEqual(cjsImpl.string, 'original esm string');
});

test('node_modules can be used by both module systems', async (t) => {
  const cwd = fixtures.path('test-runner');
  const fixture = fixtures.path('test-runner', 'mock-nm.js');
  const args = ['--experimental-test-module-mocks', fixture];
  const {
    code,
    stdout,
    signal,
  } = await common.spawnPromisified(process.execPath, args, { cwd });

  assert.strictEqual(code, 0);
  assert.strictEqual(signal, null);
  assert.match(stdout, /pass 1/);
});

test('file:// imports are supported in ESM only', async (t) => {
  const fixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs').href;
  const mock = t.mock.module(fixture, {
    namedExports: { fn() { return 42; } },
  });
  let impl = await import(fixture);

  assert.strictEqual(impl.fn(), 42);
  assert.throws(() => {
    require(fixture);
  }, { code: 'MODULE_NOT_FOUND' });
  mock.restore();
  impl = await import(fixture);
  assert.strictEqual(impl.string, 'original esm string');
});

test('mocked modules do not impact unmocked modules', async (t) => {
  const mockedFixture = fixtures.fileURL('module-mocking', 'basic-cjs.js');
  const unmockedFixture = fixtures.fileURL('module-mocking', 'basic-esm.mjs');
  t.mock.module(`${mockedFixture}`, {
    namedExports: { fn() { return 42; } },
  });
  const mockedImpl = await import(mockedFixture);
  const unmockedImpl = await import(unmockedFixture);

  assert.strictEqual(mockedImpl.fn(), 42);
  assert.strictEqual(unmockedImpl.fn, undefined);
  assert.strictEqual(unmockedImpl.string, 'original esm string');
});

test('defaultExports work with CJS mocks in both module systems', async (t) => {
  const fixture = fixtures.path('module-mocking', 'basic-cjs.js');
  const fixtureURL = pathToFileURL(fixture);
  const original = require(fixture);
  const defaultExport = Symbol('default');

  assert.strictEqual(original.string, 'original cjs string');
  t.mock.module(fixtureURL, { defaultExport });
  assert.strictEqual(require(fixture), defaultExport);
  assert.strictEqual((await import(fixtureURL)).default, defaultExport);
});

test('defaultExports work with ESM mocks in both module systems', async (t) => {
  const fixturePath = fixtures.path('module-mocking', 'basic-esm.mjs');
  const fixture = pathToFileURL(fixturePath);
  const original = await import(fixture);
  const defaultExport = Symbol('default');

  assert.strictEqual(original.string, 'original esm string');
  t.mock.module(`${fixture}`, { defaultExport });
  assert.strictEqual((await import(fixture)).default, defaultExport);
  assert.strictEqual(require(fixturePath), defaultExport);
});

test('exports option works with core module mocks in both module systems', async (t) => {
  await assertCoreModuleMockWorksInBothModuleSystems(t, 'readline', {
    exports: { fn() { return 42; } },
  });
});

async function assertGetterMockWorksInBothSystems(t, mockOptionsFactory) {
  const fixturePath = fixtures.path('module-mocking', 'basic-esm.mjs');
  const fixture = pathToFileURL(fixturePath);
  const original = await import(fixture);
  let getterCalls = 0;

  assert.strictEqual(original.string, 'original esm string');

  const options = mockOptionsFactory(() => {
    getterCalls++;
    return { mocked: true };
  });

  t.mock.module(`${fixture}`, options);

  assert.deepStrictEqual((await import(fixture)).default, { mocked: true });
  assert.deepStrictEqual(require(fixturePath), { mocked: true });
  assert.strictEqual(getterCalls, 2);
}

test('defaultExports getter works in both module systems', async (t) => {
  await assertGetterMockWorksInBothSystems(t, (getter) => ({
    get defaultExport() {
      return getter();
    },
  }));
});

test('exports.default getter works in both module systems', async (t) => {
  await assertGetterMockWorksInBothSystems(t, (getter) => ({
    exports: {
      get default() {
        return getter();
      },
    },
  }));
});
test('exports option supports default for CJS mocks in both module systems', async (t) => {
  const fixturePath = fixtures.path('module-mocking', 'basic-cjs.js');
  const fixture = pathToFileURL(fixturePath);
  const defaultExport = { val1: 5, val2: 3 };

  t.mock.module(fixture, {
    exports: {
      default: defaultExport,
      val1: 'mock value',
    },
  });

  const cjsMock = require(fixturePath);
  const esmMock = await import(fixture);

  assert.strictEqual(cjsMock, defaultExport);
  assert.strictEqual(esmMock.default, defaultExport);
  assert.strictEqual(cjsMock.val1, 'mock value');
  assert.strictEqual(esmMock.val1, 'mock value');
  assert.strictEqual(cjsMock.val2, 3);
});

test('exports option supports default for ESM mocks in both module systems', async (t) => {
  const fixturePath = fixtures.path('module-mocking', 'basic-esm.mjs');
  const fixture = pathToFileURL(fixturePath);
  const defaultExport = { mocked: true };

  t.mock.module(fixture, {
    exports: {
      default: defaultExport,
      val1: 'mock value',
    },
  });

  const esmMock = await import(fixture);
  const cjsMock = require(fixturePath);

  assert.strictEqual(esmMock.default, defaultExport);
  assert.strictEqual(esmMock.val1, 'mock value');
  assert.strictEqual(cjsMock, defaultExport);
  assert.strictEqual(cjsMock.val1, 'mock value');
});

test('mocking does not keep replaced CommonJS consumers in memory', (t) => {
  tmpdir.refresh();
  const dependency = tmpdir.resolve('replaced-dependency.cjs');
  const consumer = tmpdir.resolve('replaced-consumer.cjs');
  writeFileSync(dependency, 'module.exports = "original";');
  writeFileSync(consumer, 'exports.dependency = require("./replaced-dependency.cjs");');

  for (const value of ['first', 'second']) {
    const mock = t.mock.module(dependency, { exports: { default: value } });

    assert.strictEqual(require(consumer).dependency, value);
    mock.restore();
  }

  // The parent is this file. It would keep every replaced consumer alive.
  const loaded = module.children.filter(({ filename }) => filename === consumer);
  assert.strictEqual(loaded.length, 0);
});

test('wrong import syntax should throw error after module mocking', async () => {
  const { stdout, stderr, code } = await common.spawnPromisified(
    process.execPath,
    [
      '--experimental-test-module-mocks',
      fixtures.path('module-mocking/wrong-import-after-module-mocking.js'),
    ]
  );

  assert.strictEqual(stdout, '');
  assert.match(stderr, /Error \[ERR_MODULE_NOT_FOUND\]: Cannot find module/);
  assert.strictEqual(code, 1);
});
