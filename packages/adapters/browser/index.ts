import { chromium, type Browser, type Page } from 'playwright-core';

/** Longest capture kept: a page taller than this is cut (most of what changed is above). */
const MAX_HEIGHT = 2400;

/** A step of a journey, as work's Camera port gives it (`goto` holds the full address). */
type Step =
  | { goto: string }
  | { fill: string; with: string }
  | { click: string }
  | { check: string }
  | { see: string }
  | { shot: string };

const STEP_MS = 10_000;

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
    const byRole = page
      .getByRole('button', { name: step.click })
      .or(page.getByRole('link', { name: step.click }));
    const target = (await byRole.count()) ? byRole.first() : page.getByText(step.click).first();
    await target.click({ timeout: STEP_MS });
    await page.waitForLoadState('networkidle', { timeout: STEP_MS }).catch(() => undefined);
  } else if ('check' in step) {
    await page.getByLabel(step.check, { exact: false }).first().check({ timeout: STEP_MS });
  } else if ('see' in step) {
    // Text on screen, or the choice a closed list shows (its options are not visible elements).
    const chosen = page
      .locator('select')
      .filter({ has: page.locator('option:checked', { hasText: step.see }) });
    await page
      .getByText(step.see, { exact: false })
      .filter({ visible: true })
      .or(chosen)
      .first()
      .waitFor({ timeout: STEP_MS });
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
    async journey(
      steps: readonly Step[],
      limits: { max: number },
    ): Promise<{
      shots: { step: number; bytes: Buffer; mime: string }[];
      failed: { step: number; reason: string } | null;
    }> {
      const shots: { step: number; bytes: Buffer; mime: string }[] = [];
      const page = await (await open()).newPage({ viewport: { width, height } });
      const take = async (step: number) => {
        if (shots.length >= limits.max) return;
        const bytes = await page
          .screenshot({ type: 'jpeg', quality: 70, fullPage: false })
          .catch(() => null);
        if (bytes) shots.push({ step, bytes, mime: 'image/jpeg' });
      };
      try {
        for (const [index, step] of steps.entries()) {
          try {
            await play(page, step);
          } catch (error) {
            await take(index);
            const reason = error instanceof Error ? error.message.split('\n')[0]! : 'failed';
            return { shots, failed: { step: index, reason: reason.slice(0, 160) } };
          }
          if ('click' in step || 'shot' in step) await take(index);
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
