import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { format, pickLang } from '../src/platform/i18n.ts';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('languages', () => {
  it('follow the choice, then the browser, then French', () => {
    expect(pickLang('a=1; lang=en', 'fr-FR')).toBe('en');
    expect(pickLang(undefined, 'en-GB,en;q=0.9')).toBe('en');
    expect(pickLang(undefined, 'de-DE')).toBe('fr');
    expect(format('Hello {name}', { name: 'Ada' })).toBe('Hello Ada');
  });

  it('every texts file has the same keys in French and English', async () => {
    for (const path of files('src').filter((p) => p.endsWith('texts.ts'))) {
      const module = (await import(`../${path.split('\\').join('/')}`)) as Record<string, unknown>;
      for (const value of Object.values(module)) {
        if (!value || typeof value !== 'object' || !('fr' in value) || !('en' in value)) continue;
        const { fr, en } = value as { fr: object; en: object };
        expect(Object.keys(en).sort(), path).toEqual(Object.keys(fr).sort());
      }
    }
  });

  it('routes stay thin: no visible French or English sentence in a route', () => {
    for (const path of files('src/routes')) {
      const text = readFileSync(path, 'utf8');
      expect(text, path).not.toMatch(/>[^<>{}]*[A-Za-zÀ-ÿ]{3,} [A-Za-zÀ-ÿ]{3,}[^<>{}]*</);
    }
  });
});
