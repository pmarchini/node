// Calls run() twice for the same file. The second run starts together with the
// first one if the last argument is "parallel", and otherwise when it has ended.
import { run } from 'node:test';

const [file, order] = process.argv.slice(2);

function runFile() {
  const stream = run({
    isolation: 'none',
    files: [file],
    // The failure of the other run does not match, but has to be reported.
    testNamePatterns: 'this should pass',
  });

  stream.on('test:pass', ({ name }) => {
    console.log(`passed: ${name}`);
  });
  stream.on('test:fail', ({ details }) => {
    console.log(`failed: ${details.error.message}`);
  });
  return stream.resume();
}

const firstRun = runFile();

if (order === 'parallel') {
  runFile();
} else {
  firstRun.on('end', runFile);
}
