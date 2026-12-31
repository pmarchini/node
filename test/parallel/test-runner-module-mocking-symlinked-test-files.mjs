// Flags: --experimental-test-module-mocks
import { canCreateSymLink, skip, spawnPromisified } from '../common/index.mjs';
import tmpdir from '../common/tmpdir.js';
import assert from 'node:assert';
import { symlinkSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';

if (!canCreateSymLink()) {
  skip('insufficient privileges to create symlinks');
}

// Without isolation, only the first test file is the main module, so use two.
tmpdir.refresh();
writeFileSync(tmpdir.resolve('dependency.cjs'), 'module.exports = "original";');
for (const name of ['first', 'second']) {
  writeFileSync(tmpdir.resolve(`${name}-helper.mjs`), `
    export { default } from './dependency.cjs';
    export { config } from './${name}.mjs';
  `);
  writeFileSync(tmpdir.resolve(`${name}-target.mjs`), `
    import assert from 'node:assert';
    import { test } from 'node:test';

    export const config = {};

    test('${name} is not evaluated again', async (t) => {
      // Importers are recorded from the first mock on.
      t.mock.module('./dependency.cjs').restore();
      await import('./${name}-helper.mjs');

      t.mock.module('./dependency.cjs', { exports: { default: 'mocked' } });
      const helper = await import('./${name}-helper.mjs');

      assert.strictEqual(helper.default, 'mocked');
      assert.strictEqual(helper.config, config);
    });
  `);
  symlinkSync(tmpdir.resolve(`${name}-target.mjs`), tmpdir.resolve(`${name}.mjs`));
}

const runner = tmpdir.resolve('runner.mjs');
writeFileSync(runner, `
  import { run } from 'node:test';

  const results = [];
  const stream = run({ files: ['first.mjs', 'second.mjs'], cwd: import.meta.dirname, isolation: 'none' });
  stream.on('test:pass', ({ name }) => results.push('pass: ' + name));
  stream.on('test:fail', ({ name }) => results.push('fail: ' + name));
  for await (const _ of stream);
  console.log(JSON.stringify(results));
`);

for (const flags of [
  [],
  ['--preserve-symlinks', '--preserve-symlinks-main'],
]) {
  test(`mocking a dependency of symlinked test files with flags [${flags}]`, async () => {
    const { stdout, stderr } = await spawnPromisified(
      process.execPath, [...process.execArgv, ...flags, runner]);

    assert.strictEqual(
      stdout.trim(),
      JSON.stringify(['pass: first is not evaluated again', 'pass: second is not evaluated again']),
      stderr,
    );
  });
}
