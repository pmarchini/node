// Creates more tests while the first one is still running.
import { describe, it, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

const firstStarted = Promise.withResolvers();
const secondCreated = Promise.withResolvers();

test('first', async () => {
  firstStarted.resolve();
  await secondCreated.promise;
});

firstStarted.promise.then(() => {
  test('second', () => setImmediate());
  secondCreated.resolve();
});

describe('suite', () => {
  // The suite is already complete by then, so this test never starts.
  firstStarted.promise.then(() => it('too late for the suite', () => {}));
});
