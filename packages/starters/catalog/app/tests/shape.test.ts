import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe("Pono's shape", () => {
  it('every feature has its README', () => {
    for (const name of readdirSync('src/features'))
      expect(existsSync(join('src/features', name, 'README.md')), name).toBe(true);
  });

  // Screens import domain.ts: a Node module there breaks the page in the browser.
  it('domain.ts files stay free of Node modules', () => {
    for (const name of readdirSync('src/features')) {
      const path = join('src/features', name, 'domain.ts');
      if (existsSync(path))
        expect(readFileSync(path, 'utf8'), path).not.toMatch(/from 'node:|from "node:/);
    }
  });
});
