// Calls run() again as soon as the previous stream ends, which is while
// 'beforeExit' is being emitted.
import { run } from 'node:test';

for (const file of process.argv.slice(2)) {
  for await (const _ of run({ isolation: 'none', files: [file] }));
  console.log('stream ended');
}
