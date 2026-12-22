import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { browserCamera, plainReason } from './index.ts';

const KEY = 'k3y-that-opens-the-preview-0123456789';

describe('what a capture never shows (038c)', () => {
  it('says a failure without the address that opens the preview', () => {
    const said = plainReason(
      `page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at https://app.test/legal.html?token=${KEY}\nCall log:`,
    );
    expect(said).toBe('page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at /legal.html');
  });

  // A real browser: where one is installed (PONO_BROWSER_PATH), never in the CI's plain runner.
  const path = process.env.PONO_BROWSER_PATH;
  describe.skipIf(!path)('with a real browser', () => {
    let server: Server;
    let base = '';
    beforeAll(async () => {
      server = createServer((request, response) => {
        const url = new URL(request.url!, 'http://localhost');
        if (url.pathname === '/missing') return void response.writeHead(404).end();
        response.setHeader('content-type', 'text/html');
        const echo = url.pathname === '/echo' ? `<p>${request.url}</p>` : '';
        response.end(`<title>t</title>${echo}<a href="/missing?token=${KEY}">Legal</a>`);
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => new Promise((done) => server.close(done)));

    it('photographs neither the browser error page nor a key written by the page', async () => {
      const camera = browserCamera({ executablePath: path! });
      const same = async (url: string) =>
        (await camera.journey([{ goto: url }, { shot: 'x' }], { max: 2 })).shots.at(-1)!.bytes;
      try {
        const broken = await camera.journey(
          [{ goto: `${base}/?token=${KEY}` }, { click: 'Legal' }, { see: 'Never there' }],
          { max: 5 },
        );
        expect(broken.failed).not.toBeNull();
        expect(broken.failed!.reason).not.toContain(KEY);
        expect(broken.shots.length).toBe(2);
        // The same image whatever the key: it is not in it.
        const other = 'another-key-of-another-length-altogether-9876543210';
        expect(await same(`${base}/echo?token=${KEY}`)).toEqual(
          await same(`${base}/echo?token=${other}`),
        );
        const missing = (key: string) =>
          camera.journey([{ goto: `${base}/missing?token=${key}` }], { max: 1 });
        expect((await missing(KEY)).shots[0]!.bytes).toEqual(
          (await missing(other)).shots[0]!.bytes,
        );
      } finally {
        await camera.close();
      }
    }, 60_000);
  });
});
