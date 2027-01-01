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
        response.setHeader('content-type', 'text/html; charset=utf-8');
        if (url.pathname === '/shop') {
          const fr = request.headers['accept-language']?.startsWith('fr');
          return void response.end(`<title>t</title><header><a href="/">Samira</a></header>
            <style>.o input{position:absolute;width:1px;height:1px;clip-path:inset(50%)}</style>
            <fieldset class="o">${['S', 'M', 'XL']
              .map(
                (s) =>
                  `<label><input type="radio" name="size" value="${s}"><span>${s}</span></label>`,
              )
              .join('')}</fieldset>
            <button onclick="this.remove()">${fr ? 'Ajouter au panier plus tard' : 'Add later'}</button>
            <button onclick="o.textContent='panier:'+(document.querySelector('input:checked')||{}).value">${fr ? 'Ajouter au panier' : 'Add to cart'}</button>
            <button onclick="o.textContent='whole word'">Voir le panier (2)</button><p id="o"></p>`);
        }
        if (url.pathname === '/keys')
          return void response.end(`<title>t</title><form onsubmit="o.textContent='sent:'+i.value;return false">
            <label>Idea <input id="i"></label><button>Add</button></form><p id="o"></p>`);
        if (url.pathname === '/wide')
          return void response.end(`<meta name="viewport" content="width=device-width"><title>t</title><p id="o"></p>
            <script>o.textContent='wide:'+innerWidth+(navigator.maxTouchPoints?' touch':'')</script>`);
        if (url.pathname === '/head')
          return void response.end(`<html lang="fr"><title>Accueil</title><meta name="description" content="Six leçons ${KEY}">
            <meta name="robots" content="noindex"><link rel="alternate" hreflang="en" href="/head?token=${KEY}&lang=en"><p>x</p>`);
        if (url.pathname === '/long')
          return void response.end(`<title>t</title><p id="o">top</p><p style="margin-top:3000px">Far below</p>
            <script>addEventListener('scroll',()=>o.textContent='moved')</script>`);
        if (url.pathname === '/crash')
          return void response.end(`<title>t</title><p id="o">Form</p><script>
            console.error('%o\\n\\n%s', new TypeError('The form crashed'), 'in Contact');o.textContent='A problem';Nope.start()</script>`);
        if (url.pathname === '/kept')
          return void response.end(`<title>t</title><button onclick="localStorage.n=1;o.textContent='kept'">Keep</button>
            <p id="o"></p><script>o.textContent=localStorage.n?'kept':'nothing kept'</script>`);
        const echo = url.pathname === '/echo' ? `<p>${request.url}</p>` : '';
        response.end(`<title>t</title>${echo}<a href="/missing?token=${KEY}">Legal</a>`);
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => new Promise((done) => server.close(done)));

    it('clicks the exact name first, never a letter inside a word, in the language asked (060: C1, C2, C3)', async () => {
      const camera = browserCamera({ executablePath: path! });
      const shop = { goto: `${base}/shop` };
      const play = (steps: Parameters<typeof camera.journey>[0], language: 'fr' | 'en') =>
        camera.journey([shop, ...steps], { max: 9, language });
      try {
        const bought = await play(
          [{ click: 'M' }, { click: 'Ajouter au panier' }, { see: 'panier:M' }],
          'fr',
        );
        expect(bought.failed).toBeNull();
        expect(
          (await play([{ click: 'XL' }, { click: 'Add to cart' }, { see: 'panier:XL' }], 'en'))
            .failed,
        ).toBeNull();
        // The whole words of a longer name, whatever the case.
        expect(
          (await play([{ click: 'voir le panier' }, { see: 'whole word' }], 'fr')).failed,
        ).toBeNull();
        // A size the page does not have is said missing: the logo is not clicked for its « a ».
        const none = await play([{ click: 'A' }], 'fr');
        expect(none.failed).toEqual({ step: 1, reason: 'nothing to click reads « A »' });
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('sends a form with the keyboard alone, one capture per key (065: J3)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const played = await camera.journey(
          [
            { goto: `${base}/keys` },
            { press: 'Tab' },
            { type: 'by hand' },
            { press: 'Tab' },
            { press: 'Enter' },
            { see: 'sent:by hand' },
          ],
          { max: 9 },
        );
        expect(played.failed).toBeNull();
        expect(played.shots.map((shot) => shot.step)).toEqual([1, 3, 4, 5]);
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('plays a journey on a phone when asked (076)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const open = { goto: `${base}/wide` };
        const phone = await camera.journey([open, { see: 'wide:390 touch' }], {
          max: 2,
          phone: true,
        });
        expect(phone.failed).toBeNull();
        const desktop = await camera.journey([open, { see: 'wide:1280' }], { max: 2 });
        expect(desktop.failed).toBeNull();
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('reads what a page says of itself, without its opening key (076)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const url = `${base}/head?token=${KEY}`;
        const head = {
          lang: 'fr',
          title: 'Accueil',
          description: 'Six leçons …',
          robots: 'noindex',
          alternates: ['en /head?token=…&lang=en'],
        };
        expect((await camera.capture(url))?.head).toEqual(head);
        const played = await camera.journey([{ goto: url }, { shot: 'x' }], { max: 2 });
        expect(played.shots.at(-1)?.head).toEqual(head);
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('brings to the eye the text it looks for (076)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const steps = [{ goto: `${base}/long` }, { see: 'Far below' }, { see: 'moved' }];
        expect((await camera.journey(steps, { max: 2 })).failed).toBeNull();
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('says what the browser reported when a journey breaks (076)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const { failed } = await camera.journey([{ goto: `${base}/crash` }, { see: 'Form' }], {
          max: 2,
        });
        expect(failed!.reason).toContain('« TypeError: The form crashed in Contact »');
        expect(failed!.reason).toContain('« Nope is not defined »');
      } finally {
        await camera.close();
      }
    }, 60_000);

    it('starts each journey in a browser that has kept nothing (067: C4)', async () => {
      const camera = browserCamera({ executablePath: path! });
      try {
        const open = { goto: `${base}/kept` };
        const first = await camera.journey([open, { click: 'Keep' }, open, { see: 'kept' }], {
          max: 9,
        });
        expect(first.failed).toBeNull();
        const second = await camera.journey([open, { see: 'nothing kept' }], { max: 9 });
        expect(second.failed).toBeNull();
      } finally {
        await camera.close();
      }
    }, 60_000);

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
