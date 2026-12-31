// The global after() hook finishes later than the test.
import { after, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

after(async () => {
  await setImmediate();
  throw new Error('global after() hook failed');
});

test('passes', () => {});
