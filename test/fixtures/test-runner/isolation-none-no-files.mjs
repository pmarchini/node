// Calls run() without test files, and creates the tests itself. The immediate makes
// sure that the test runner is already waiting for the end of the run by then.
await import('./isolation-none-keep-alive.mjs');
await new Promise(setImmediate);
await import('./isolation-none-global-after.mjs');
