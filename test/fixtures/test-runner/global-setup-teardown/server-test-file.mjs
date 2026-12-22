import { once } from 'node:events';
import { Agent, get } from 'node:http';
import { test } from 'node:test';

test('leaves a connection to the server open', async () => {
  const request = get(process.env.SERVER_URL, { agent: new Agent({ keepAlive: true }) });
  const [response] = await once(request, 'response');
  response.resume();
  await once(response, 'end');
});
