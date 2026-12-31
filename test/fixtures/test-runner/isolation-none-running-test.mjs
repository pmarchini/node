// Creates more tests while the first one is still running.
import { describe, it, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

test('first', () => setTimeout(100));
setImmediate(() => test('second', () => setTimeout(100)));

describe('suite', () => {
  // The suite is already complete by then, so this test never starts.
  setImmediate(() => it('too late for the suite', () => {}));
});
