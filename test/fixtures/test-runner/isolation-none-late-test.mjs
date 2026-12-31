// Creates a test after the run has ended.
import { test } from 'node:test';

test('in time', () => {});

// Unlike a timer, this event is never emitted before the end of the run.
process.once('beforeExit', () => {
  test('late', () => {});
});
