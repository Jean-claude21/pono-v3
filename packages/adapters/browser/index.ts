import {
  chromium,
  type Browser,
  type ConsoleMessage,
  type Locator,
  type Page,
} from 'playwright-core';

/** Longest capture kept: a page taller than this is cut (most of what changed is above). */
const MAX_HEIGHT = 2400;

/** A step of a journey, as work's Camera port gives it (`goto` holds the full address). */
type Step =
  | { goto: string }
  | { fill: string; with: string }
  | { click: string }
  | { check: string }
  | { see: string }
  | { press: string }
  | { type: string }
  | { shot: string };

const STEP_MS = 10_000;

/** A failure in words, its addresses cut to their path: a preview's address is a key (038c). */
export const plainReason = (message: string): string =>
  message
    .split('\n')[0]!
    .replace(/https?:\/\/[^\s"'»)]+/g, (url) => (URL.canParse(url) ? new URL(url).pathname : '…'))
    .slice(0, 160);

/** What a console error says: its errors by their message, never the « %o » of its format (076). */
async function writtenBy(message: ConsoleMessage): Promise<string> {
  const parts = await Promise.all(
    message
      .args()
      .map((arg) =>
        arg
          .evaluate((value: unknown) =>
            value instanceof Error ? `${value.name}: ${value.message}` : String(value),
          )
          .catch(() => ''),
      ),
  );
  const words = parts.map((part) => part.replace(/%[a-zA-Z]/g, '').trim()).filter(Boolean);
  return words
    .slice(0, 2)
    .map((part) => part.split('\n')[0]!)
    .join(' ');
}

/** The long values of an address's query: what opens it, never to be read in an image. */
const keysOf = (url: string): string[] =>
  URL.canParse(url) ? [...new URL(url).searchParams.values()].filter((v) => v.length >= 16) : [];

/** Takes the opening keys out of what the page writes, so that no image shows them (038c). */
async function hideKeys(page: Page, keys: readonly string[]): Promise<void> {
  if (!keys.length) return;
  await page.evaluate(
    `(() => { const keys = ${JSON.stringify(keys)};
      const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) for (const key of keys)
        if (texts.currentNode.data.includes(key))
          texts.currentNode.data = texts.currentNode.data.split(key).join('…'); })()`,
  );
}

/** What a page says of itself and no image shows: tab title, description, languages, robots (076). */
export interface PageHead {
  lang: string;
  title: string;
  description: string;
  robots: string;
  /** Its versions in other languages: « en /contact?lang=en ». */
  alternates: string[];
}

/** Reads it as the browser has it; addresses keep their path, and no opening key (038c). */
async function headOf(page: Page, keys: readonly string[]): Promise<PageHead | null> {
  const head = (await page
    .evaluate(
      `(() => { const one = (q) => (document.querySelector(q)?.getAttribute('content') || '').trim().slice(0, 300);
        return { lang: document.documentElement.lang.slice(0, 20), title: document.title.trim().slice(0, 200),
          description: one('meta[name="description"]'), robots: one('meta[name="robots"]').slice(0, 80),
          alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].slice(0, 6).map((l) => {
            const at = new URL(l.href, location.href);
            return (l.hreflang + ' ' + at.pathname + at.search).slice(0, 160); }) }; })()`,
    )
    .catch(() => null)) as PageHead | null;
  if (!head) return null;
  const clean = (text: string) => keys.reduce((t, key) => t.split(key).join('…'), text);
  return {
    lang: clean(head.lang),
    title: clean(head.title),
    description: clean(head.description),
    robots: clean(head.robots),
    alternates: head.alternates.map(clean),
  };
}

/** A phone's screen, as wide as the captures of the pages on a phone. */
const PHONE = { width: 390, height: 844 };

/** The browser's own error page: it writes the whole address, key included. */
const onErrorPage = (page: Page) => page.url().startsWith('chrome-error:');

/**
 * The image of a page that did not open, in place of the browser's (038c): its path and its HTTP
 * status. Drawn in a page of its own, as the failed one may still be moving.
 */
async function closedPage(
  browser: Browser,
  size: { width: number; height: number },
  asked: { url: string; status: number | null },
): Promise<Buffer> {
  const page = await browser.newPage({ viewport: size });
  try {
    const path = URL.canParse(asked.url) ? new URL(asked.url).pathname : '';
    await page.setContent(
      '<main style="font:16px/1.5 system-ui,sans-serif;padding:48px"><h1 style="font-size:22px"></h1><p>Cette page ne s’ouvre pas. · This page did not open.</p></main>',
    );
    await page
      .locator('h1')
      .evaluate(
        (h1, text) => (h1.textContent = text),
        `${asked.status ? `HTTP ${asked.status}` : 'Error'} ${path}`.trim(),
      );
    return await page.screenshot({ type: 'jpeg', quality: 70 });
  } finally {
    await page.close().catch(() => undefined);
  }
}

type Language = 'fr' | 'en';
const LOCALE = { fr: 'fr-FR', en: 'en-US' } as const;

/**
 * What a person clicks when they read these words (spec 060): the exact name first, then the whole
 * words, then a part of a longer name. « M » is a size, never the « m » of a logo: words of one or
 * two letters are not looked for inside others.
 */
async function named(page: Page, words: string): Promise<Locator> {
  const whole = new RegExp(
    `(?<![\\p{L}\\p{N}])${words.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
    'iu',
  );
  const ways: { name: string | RegExp; exact: boolean }[] = [
    { name: words, exact: true },
    { name: whole, exact: false },
    ...(words.trim().length > 2 ? [{ name: words, exact: false }] : []),
  ];
  const find = async (): Promise<Locator | null> => {
    for (const { name, exact } of ways) {
      const pressed = page
        .getByRole('button', { name, exact })
        .or(page.getByRole('link', { name, exact }))
        .or(page.getByRole('tab', { name, exact }))
        .or(page.getByRole('menuitem', { name, exact }));
      // A choice is often drawn by its label, over a control the eye does not see: the label is clicked.
      const chosen = page.locator('label').filter({
        has: page
          .getByRole('radio', { name, exact })
          .or(page.getByRole('checkbox', { name, exact })),
      });
      for (const found of [pressed, chosen, page.getByText(name, { exact })]) {
        const seen = found.filter({ visible: true });
        if (await seen.count()) return seen.first();
      }
    }
    return null;
  };
  // The page may still be drawing it.
  for (const end = Date.now() + STEP_MS; ; await page.waitForTimeout(200)) {
    const found = await find();
    if (found) return found;
    if (Date.now() > end) throw new Error(`nothing to click reads « ${words} »`);
  }
}

/** One step played like a person: a field by its label (or placeholder), a button by its text. */
async function play(page: Page, step: Step): Promise<void> {
  if ('goto' in step) {
    await page.goto(step.goto, { waitUntil: 'networkidle', timeout: 20_000 });
  } else if ('fill' in step) {
    const byLabel = page.getByLabel(step.fill, { exact: false }).first();
    const field = (await byLabel.count()) ? byLabel : page.getByPlaceholder(step.fill).first();
    // A list is chosen from by what the person reads in it.
    if ((await field.count()) && (await field.evaluate((e) => e.tagName)) === 'SELECT') {
      await field.selectOption({ label: step.with }, { timeout: STEP_MS });
      await page.waitForLoadState('networkidle', { timeout: STEP_MS }).catch(() => undefined);
    } else await field.fill(step.with, { timeout: STEP_MS });
  } else if ('click' in step) {
    await (await named(page, step.click)).click({ timeout: STEP_MS });
    await page.waitForLoadState('networkidle', { timeout: STEP_MS }).catch(() => undefined);
  } else if ('check' in step) {
    await page.getByLabel(step.check, { exact: false }).first().check({ timeout: STEP_MS });
  } else if ('press' in step) {
    await page.keyboard.press(step.press);
    // Enter may send a form; Tab only moves the focus.
    await page.waitForLoadState('networkidle', { timeout: STEP_MS }).catch(() => undefined);
  } else if ('type' in step) {
    await page.keyboard.type(step.type);
  } else if ('see' in step) {
    // Text on screen, or the choice a closed list shows (its options are not visible elements).
    const chosen = page
      .locator('select')
      .filter({ has: page.locator('option:checked', { hasText: step.see }) });
    const seen = page
      .getByText(step.see, { exact: false })
      .filter({ visible: true })
      .or(chosen)
      .first();
    await seen.waitFor({ timeout: STEP_MS });
    // The eye goes there: the next capture shows it (076).
    await seen.scrollIntoViewIfNeeded({ timeout: STEP_MS }).catch(() => undefined);
  }
}

/**
 * Photographs a page with a headless Chromium (implements work's Camera). One browser, started on
 * the first capture and started again if it died; one page per capture.
 */
export function browserCamera(options: {
  executablePath: string;
  width?: number;
  height?: number;
}) {
  let browser: Browser | null = null;
  const width = options.width ?? 1280;
  const height = options.height ?? 800;
  async function open(): Promise<Browser> {
    if (browser?.isConnected()) return browser;
    browser = await chromium.launch({ executablePath: options.executablePath });
    return browser;
  }
  return {
    async capture(
      url: string,
      shot: { width?: number; language?: Language } = {},
    ): Promise<{ bytes: Buffer; mime: string; head: PageHead | null } | null> {
      const wide = shot.width ?? width;
      const page = await (
        await open()
      ).newPage({
        viewport: { width: wide, height },
        locale: LOCALE[shot.language ?? 'en'],
      });
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 20_000 });
        if (onErrorPage(page)) return null;
        await hideKeys(page, keysOf(url));
        const full = (await page.evaluate('document.documentElement.scrollHeight')) as number;
        const bytes = await page.screenshot({
          type: 'jpeg',
          quality: 70,
          fullPage: true,
          clip: { x: 0, y: 0, width: wide, height: Math.max(height, Math.min(full, MAX_HEIGHT)) },
        });
        return { bytes, mime: 'image/jpeg', head: await headOf(page, keysOf(url)) };
      } catch {
        return null;
      } finally {
        await page.close().catch(() => undefined);
      }
    },
    async journey(
      steps: readonly Step[],
      limits: { max: number; language?: Language; phone?: boolean },
    ): Promise<{
      shots: { step: number; bytes: Buffer; mime: string; head: PageHead | null }[];
      failed: { step: number; reason: string } | null;
    }> {
      const shots: { step: number; bytes: Buffer; mime: string; head: PageHead | null }[] = [];
      const chrome = await open();
      const size = limits.phone ? PHONE : { width, height };
      const page = await chrome.newPage({
        viewport: size,
        ...(limits.phone ? { isMobile: true, hasTouch: true } : {}),
        locale: LOCALE[limits.language ?? 'en'],
      });
      const asked: { url: string; status: number | null } = { url: '', status: null };
      let unopened = false;
      page.on('request', (request) => {
        if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return;
        Object.assign(asked, { url: request.url(), status: null });
        unopened = false;
      });
      page.on('response', (response) => {
        if (response.request().isNavigationRequest() && response.url() === asked.url)
          asked.status = response.status();
      });
      // What the page itself said went wrong: the agent has no browser to read it in (076).
      const said = new Set<string>();
      const hearing: Promise<void>[] = [];
      const hear = (text: string) => {
        if (said.size < 2 && text.trim()) said.add(plainReason(text.trim()));
      };
      page.on('pageerror', (error) => hear(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') hearing.push(writtenBy(message).then(hear));
      });
      const keys = steps.flatMap((step) => ('goto' in step ? keysOf(step.goto) : []));
      const photograph = async (): Promise<Buffer> => {
        const closed = () => unopened || onErrorPage(page);
        if (!closed()) {
          await hideKeys(page, keys);
          const bytes = await page.screenshot({ type: 'jpeg', quality: 70, fullPage: false });
          // The error page may have come meanwhile: that image is not kept.
          if (!closed()) return bytes;
        }
        return closedPage(chrome, size, asked);
      };
      const take = async (step: number) => {
        if (shots.length >= limits.max) return;
        const bytes = await photograph().catch(() => null);
        if (!bytes) return;
        const head = unopened || onErrorPage(page) ? null : await headOf(page, keys);
        shots.push({ step, bytes, mime: 'image/jpeg', head });
      };
      try {
        for (const [index, step] of steps.entries()) {
          try {
            await play(page, step);
          } catch (error) {
            unopened ||= error instanceof Error && error.message.includes('net::ERR_');
            await take(index);
            const reason = error instanceof Error ? plainReason(error.message) : 'failed';
            await Promise.all(hearing);
            const heard = [...said].map((text) => `« ${text} »`).join(', ');
            return {
              shots,
              failed: {
                step: index,
                reason: heard ? `${reason}; the browser reported ${heard}` : reason,
              },
            };
          }
          if ('click' in step || 'press' in step || 'shot' in step) await take(index);
        }
        const last = steps.length - 1;
        if (!shots.some((shot) => shot.step === last)) await take(last);
        return { shots, failed: null };
      } finally {
        await page.close().catch(() => undefined);
      }
    },
    async close() {
      await browser?.close().catch(() => undefined);
      browser = null;
    },
  };
}
