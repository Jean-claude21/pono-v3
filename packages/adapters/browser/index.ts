import { chromium, type Browser } from 'playwright-core';

/** Longest capture kept: a page taller than this is cut (most of what changed is above). */
const MAX_HEIGHT = 2400;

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
      shot: { width?: number } = {},
    ): Promise<{ bytes: Buffer; mime: string } | null> {
      const wide = shot.width ?? width;
      const page = await (await open()).newPage({ viewport: { width: wide, height } });
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 20_000 });
        const full = (await page.evaluate('document.documentElement.scrollHeight')) as number;
        const bytes = await page.screenshot({
          type: 'jpeg',
          quality: 70,
          fullPage: true,
          clip: { x: 0, y: 0, width: wide, height: Math.max(height, Math.min(full, MAX_HEIGHT)) },
        });
        return { bytes, mime: 'image/jpeg' };
      } catch {
        return null;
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
