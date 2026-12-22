import { once } from 'node:events';
import { createServer } from 'node:http';

// The connections stay open until globalTeardown() closes the server.
const server = createServer({ keepAliveTimeout: 0 }, (request, response) => {
  response.end();
});

async function globalSetup() {
  server.listen(0);
  await once(server, 'listening');
  process.env.SERVER_URL = `http://localhost:${server.address().port}`;
}

async function globalTeardown() {
  server.close();
  await once(server, 'close');
  console.log('Global teardown executed');
}

export { globalSetup, globalTeardown };
