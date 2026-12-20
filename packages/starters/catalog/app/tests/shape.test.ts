import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe("Pono's shape", () => {
  it('every feature has its README', () => {
    for (const name of readdirSync('src/features'))
      expect(existsSync(join('src/features', name, 'README.md')), name).toBe(true);
  });
});
