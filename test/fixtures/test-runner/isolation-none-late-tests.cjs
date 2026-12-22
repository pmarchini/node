'use strict';
// Registers tests after the file was loaded. Only one activity is pending at a
// time, so the test runner has to wait for each kind of activity on its own.
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const { pbkdf2 } = require('node:crypto');
const { createSocket } = require('node:dgram');
const { Resolver } = require('node:dns/promises');
const { once } = require('node:events');
const { createServer: createHttpServer } = require('node:http');
const { connect, createServer } = require('node:net');
const { after, test } = require('node:test');
const { setImmediate, setTimeout } = require('node:timers/promises');
const { promisify } = require('node:util');
const { Worker } = require('node:worker_threads');

// This takes 100 to 200 ms, which is longer than the test runner waits between
// two checks.
async function waitForOtherCode() {
  await once(process, 'tick');
  await once(process, 'tick');
}

async function registerLateTests() {
  await setImmediate();
  await (await fetch(process.env.SLOW_URL)).text();
  test('after a response over a connection that was just used', () => {});

  await setTimeout(100);
  test('after a timer', () => {});

  const immediatesStart = Date.now();
  while (Date.now() - immediatesStart < 100) {
    await setImmediate();
  }
  test('after immediates', () => {});

  // The DNS query that other code started has a timer with an interval of 1000 ms.
  // This makes it due at the same time as the timer of the test runner.
  await setTimeout(100);
  const blockingStart = Date.now();
  while (Date.now() - blockingStart < 1000);
  await setTimeout(100);
  test('after blocking the event loop', () => {});

  // Only the accepted connection keeps the event loop alive. It is handed over to
  // an HTTP server that does not listen itself.
  await new Promise((resolve) => {
    const httpServer = createHttpServer();
    const server = createServer((socket) => {
      server.close();
      httpServer.emit('connection', socket);
      socket.on('close', resolve);
    });
    server.listen(0, async () => {
      const client = connect(server.address().port).unref();
      await setTimeout(100, undefined, { ref: false });
      client.end();
    });
  });
  test('after an accepted connection', () => {});

  await (await fetch(process.env.SLOW_URL)).text();
  test('after a response over a connection that was in use', () => {});

  await promisify(pbkdf2)('password', 'salt', 500_000, 64, 'sha512');
  test('after a request', () => {});

  await once(spawn(process.execPath, ['-e', 'setTimeout(() => {}, 100)']), 'exit');
  test('after a child process', () => {});

  await once(new Worker('setTimeout(() => {}, 100)', { eval: true }), 'exit');
  test('after a worker', () => {});

  navigator.locks.request('lock', () => setTimeout(100, undefined, { ref: false }));
  await navigator.locks.request('lock', () => {});
  test('after a lock', () => {});

  const unresponsiveServer = createSocket('udp4').unref().bind(0, '127.0.0.1');
  await once(unresponsiveServer, 'listening');
  const resolver = new Resolver({ timeout: 100, tries: 1 });
  resolver.setServers([`127.0.0.1:${unresponsiveServer.address().port}`]);
  await assert.rejects(resolver.resolve4('example.org'), { code: 'ETIMEOUT' });
  test('after a DNS query', () => {});

  // Only the test itself is pending, and after that only the global hook.
  after(async () => {
    await waitForOtherCode();
    console.log('global after() hook ran');
  });
  test('that waits for other code', waitForOtherCode);
}

test('while the file is loaded', () => {});
registerLateTests();
