import { after, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

after(async () => {
  // This takes longer than the test runner waits between two checks.
  await setTimeout(200);
  Promise.reject(new Error('after'));
});

test('ok', () => {});
