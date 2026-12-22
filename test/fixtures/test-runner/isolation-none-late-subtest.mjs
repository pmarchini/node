// The test is added to a suite that is already complete, so it never starts.
import { describe, it } from 'node:test';

describe('suite', () => {
  setImmediate(() => it('late', () => {}));
});
