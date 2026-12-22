// The suite, its test and the global after() hook wait for something that other
// code in the process does. The run() stream must not end before they finish.
import { once } from 'node:events';
import { after, describe, it } from 'node:test';

// This takes 100 to 200 ms, which is longer than the test runner waits between
// two checks.
async function waitForOtherCode() {
  await once(process, 'tick');
  await once(process, 'tick');
}

after(async () => {
  await waitForOtherCode();
  console.log('global after() hook ran');
  throw new Error('global after() hook failed');
});

describe('suite', async () => {
  await waitForOtherCode();

  it('passes', waitForOtherCode);
});
