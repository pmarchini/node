// Regression fixture for https://github.com/nodejs/node/issues/60020.
// A cluster worker keeps its IPC channel ref'ed, so 'beforeExit' is never
// emitted in the worker.
import cluster from 'node:cluster';
import { run } from 'node:test';

if (cluster.isPrimary) {
  const worker = cluster.fork();

  worker.on('exit', (code) => {
    process.exitCode = code;
  });
} else {
  const stream = run({ isolation: 'none', files: [process.argv[2]] });

  stream.on('end', () => {
    console.log('stream ended');
    cluster.worker.disconnect();
  });
  stream.resume();
}
