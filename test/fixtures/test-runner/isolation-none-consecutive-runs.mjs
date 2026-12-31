// Calls run() again as soon as the previous stream ends.
import { run } from 'node:test';

for (const file of process.argv.slice(2)) {
  for await (const _ of run({ isolation: 'none', files: [file] }));
  console.log('stream ended');
}
