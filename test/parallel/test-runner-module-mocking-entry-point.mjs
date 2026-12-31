// Flags: --experimental-test-module-mocks
import { skip } from '../common/index.mjs';
import * as fixtures from '../common/fixtures.mjs';
import tmpdir from '../common/tmpdir.js';
import assert from 'node:assert';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

if (!isMainThread) {
  skip('registering customization hooks in Workers does not work');
}

export const config = {};

// This file has to be the ES module entry point, so it cannot be part of
// test-runner-module-mocking.js.
test('mocking a dependency of the entry point does not evaluate it again', async (t) => {
  tmpdir.refresh();
  const dependency = fixtures.fileURL('module-mocking', 'reset-dependency.mjs');
  const consumer = pathToFileURL(tmpdir.resolve('consumer.mjs'));
  writeFileSync(consumer, `
    export { default } from ${JSON.stringify(dependency)};
    export { config } from ${JSON.stringify(import.meta.url)};
  `);
  t.mock.module(dependency).restore(); // Importers are recorded from the first mock on.
  await import(dependency);
  assert.strictEqual((await import(consumer)).default(), 'original dependency');

  t.mock.module(dependency, { exports: { default: () => 'mocked' } });
  const reloadedConsumer = await import(consumer);

  assert.strictEqual(reloadedConsumer.default(), 'mocked');
  assert.strictEqual(reloadedConsumer.config, config);
});
