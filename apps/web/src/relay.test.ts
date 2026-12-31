import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { relay } from './relay.ts';

it('answers when the API does not, instead of throwing (076)', async () => {
  const server = createServer((_request, response) => response.end('here'));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = () => relay(api, new Request('http://console.test/v1/me'));
  expect(await (await ask()).text()).toBe('here');
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  const answer = await ask();
  expect(answer.status).toBe(502);
  expect(await answer.json()).toMatchObject({ error: { code: 'unavailable' } });
});
