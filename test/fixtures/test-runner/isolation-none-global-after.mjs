// The global after() hook takes longer than the test.
import { after, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

after(async () => {
  await setTimeout(100);
  throw new Error('global after() hook failed');
});

test('passes', () => {});
