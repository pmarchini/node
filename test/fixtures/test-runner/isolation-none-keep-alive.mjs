// Runs test files in a process that other code keeps alive, which means that
// 'beforeExit' is never emitted. The run() stream has to end regardless.
import { run } from 'node:test';

// The parent process keeps this pipe open until it ends.
process.stdin.resume();

const stream = run({ isolation: 'none', files: process.argv.slice(2) });

stream.on('test:pass', ({ name }) => {
  console.log(`passed: ${name}`);
});
stream.on('test:fail', ({ details }) => {
  console.log(`failed: ${details.error.message}`);
});
stream.on('test:summary', ({ success }) => {
  console.log(`summary success=${success}`);
});
stream.on('end', () => {
  console.log('stream ended');
  process.stdin.pause();
});
stream.resume();
