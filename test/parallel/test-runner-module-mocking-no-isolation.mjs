// Flags: --experimental-test-module-mocks
import { mustCall, skip } from '../common/index.mjs';
import tmpdir from '../common/tmpdir.js';
import assert from 'node:assert';
import { writeFileSync } from 'node:fs';
import { run } from 'node:test';
import { isMainThread } from 'node:worker_threads';

if (!isMainThread) {
  skip('registering customization hooks in Workers does not work');
}

// Mocking a dependency must not evaluate a running test file again, or remove
// it from require.cache. Without isolation, only the first file is the main
// module, so load more than one file of each kind.
tmpdir.refresh();
writeFileSync(tmpdir.resolve('dependency.cjs'), 'module.exports = "original";');

function writeESMTestFile(name) {
  const file = tmpdir.resolve(`${name}.mjs`);
  writeFileSync(tmpdir.resolve(`${name}-helper.mjs`), `
    export { default } from './dependency.cjs';
    export { config } from './${name}.mjs';
  `);
  writeFileSync(file, `
    import assert from 'node:assert';
    import { test } from 'node:test';

    export const config = {};

    for (const value of ['first mock', 'second mock']) {
      test('${name} uses the ' + value, async (t) => {
        t.mock.module('./dependency.cjs', { exports: { default: value } });

        const helper = await import('./${name}-helper.mjs');

        assert.strictEqual(helper.default, value);
        assert.strictEqual(helper.config, config);
      });
    }
  `);
  return file;
}

function writeCommonJSTestFile(name) {
  const file = tmpdir.resolve(`${name}.cjs`);
  writeFileSync(file, `
    const assert = require('node:assert');
    const { test } = require('node:test');

    test('${name} stays in require.cache', (t) => {
      t.mock.module('./dependency.cjs').restore(); // Importers are recorded from the first mock on.
      require('./dependency.cjs');

      t.mock.module('./dependency.cjs', { exports: { default: 'mocked' } });

      assert.strictEqual(require.cache[__filename], module);
    });
  `);
  return file;
}

const stream = run({
  files: [
    writeESMTestFile('esm-a'),
    writeESMTestFile('esm-b'),
    writeCommonJSTestFile('cjs-a'),
    writeCommonJSTestFile('cjs-b'),
  ],
  isolation: 'none',
});

const failures = [];
stream.on('test:fail', ({ name, details }) => failures.push([name, details.error.cause]));
stream.on('test:pass', mustCall(6));
for await (const _ of stream);
assert.deepStrictEqual(failures, []);
