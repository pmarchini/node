// Leaves activity behind that does not keep the event loop alive.
import { createServer } from 'node:http';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';

test('passes', () => {
  setInterval(() => {}, 1000).unref();
  createServer().listen(0).unref();
  new Worker('setInterval(() => {}, 1000)', { eval: true }).unref();
});
