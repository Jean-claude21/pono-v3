import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, themeFromCookie } from './index.ts';

const css = readFileSync(new URL('./styles/pono.css', import.meta.url), 'utf8');

describe('design', () => {
  it('reads the theme cookie and falls back to auto', () => {
    expect(themeFromCookie('a=1; pono_theme=light')).toBe('light');
    expect(themeFromCookie('pono_theme=dark')).toBe('dark');
    expect(themeFromCookie('pono_theme=sepia')).toBe('auto');
    expect(themeFromCookie(undefined)).toBe('auto');
  });

  it("is near black and white: neither Nettio's yellow nor the former indigo", () => {
    expect(css).not.toMatch(/#E8B04B|#F0C46E|#8a5a00/i);
    expect(css).not.toMatch(/#4f46e5|#6d6af0/i);
    expect(css).toContain('--acc-fill:#1d1c1a');
  });

  it('forces no radius: each part has its own', () => {
    expect(css).not.toMatch(/border-radius:[^;}]*!important/);
  });

  it.each(['dark', 'light'])(
    'reads well in %s: every text colour has a contrast of 4.5',
    (theme) => {
      const block = theme === 'dark' ? /:root\{([^}]*)\}/ : /\[data-theme=light\]\{([^}]*)\}/;
      const rules = block.exec(css)![1]!;
      const colour = (name: string) => {
        const found = new RegExp(`--${name}:(#[0-9a-f]{3,6})[;}]`, 'i').exec(`${rules};`);
        expect(found, name).not.toBeNull();
        const hex = found![1]!.slice(1);
        return hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
      };
      const light = (hex: string) => {
        const [r, g, b] = [0, 2, 4]
          .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
          number,
          number,
          number,
        ];
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrast = (a: string, b: string) => {
        const [x, y] = [light(colour(a)), light(colour(b))].sort((m, n) => n - m) as [
          number,
          number,
        ];
        return (x + 0.05) / (y + 0.05);
      };
      for (const text of [
        'text',
        'text-2',
        'text-3',
        'green',
        'red',
        'you',
        'violet',
        'teal',
        'pink',
      ])
        for (const ground of ['bg', 'panel', 'section', 'sec'])
          expect(contrast(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast('on-acc', 'acc-fill')).toBeGreaterThanOrEqual(4.5);
      expect(contrast('you-on', 'you')).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('carries no Nettio-only garment icon', () => {
    expect(ICON_NAMES.some((name) => name.startsWith('g-'))).toBe(false);
  });
});
