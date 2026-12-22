// Runs test files in a process that other code keeps alive, which means that
// 'beforeExit' is never emitted. The run() stream has to end regardless.
import { createSocket } from 'node:dgram';
import { Resolver } from 'node:dns';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { run } from 'node:test';
import { Worker } from 'node:worker_threads';

setInterval(() => process.emit('tick'), 100);
await once(new Worker('setInterval(() => {}, 1000)', { eval: true }), 'online');

// The DNS resolver uses libuv directly, like addons and embedders do. The query
// must not be repeated, because that would start something new.
const unresponsiveServer = createSocket('udp4').bind(0, '127.0.0.1');
await once(unresponsiveServer, 'listening');
const resolver = new Resolver({ timeout: 2 ** 31 - 1, maxTimeout: 2 ** 31 - 1 });
resolver.setServers([`127.0.0.1:${unresponsiveServer.address().port}`]);
resolver.resolve4('example.org', () => {});

const server = createServer(async (request, response) => {
  response.flushHeaders();
  if (request.url === '/slow') {
    // This takes 100 to 200 ms, without starting anything.
    await once(process, 'tick');
    await once(process, 'tick');
  }
  response.end();
}).listen(0);
await once(server, 'listening');
const url = `http://localhost:${server.address().port}`;
process.env.SLOW_URL = `${url}/slow`;

// This is still in progress when the test runner starts. The test file can reuse
// the connection once the response is complete.
await fetch(process.env.SLOW_URL);

// The test file can reuse this connection in the next turn of the event loop.
await (await fetch(url)).text();

const stream = run({ isolation: 'none', files: process.argv.slice(2) });

stream.on('test:pass', ({ name }) => {
  console.log(`passed: ${name}`);
});
stream.on('test:fail', ({ details }) => {
  console.log(`failed: ${details.error.message}`);
});
stream.on('test:summary', ({ file, success }) => {
  if (file === undefined) {
    console.log(`summary success=${success}`);
  }
});
stream.on('end', () => {
  console.log('stream ended');
  process.exit();
});
stream.resume();
