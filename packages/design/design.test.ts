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

  it("swaps only Nettio's yellow for Pono's indigo", () => {
    expect(css).not.toMatch(/#E8B04B|#F0C46E|#8a5a00/i);
    expect(css).toContain('--acc-fill:#4f46e5');
  });

  it('keeps the light radius scale: 2 px marks, 3 px controls, 4 px containers', () => {
    expect(css).toMatch(/\{border-radius:2px !important\}/);
    expect(css).toMatch(/\{border-radius:3px !important\}/);
    expect(css).toMatch(/\{border-radius:4px !important\}/);
  });

  it('carries no Nettio-only garment icon', () => {
    expect(ICON_NAMES.some((name) => name.startsWith('g-'))).toBe(false);
  });
});
