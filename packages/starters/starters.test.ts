import { execSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readyFeatureFiles, readyFeatures, readyFeaturesNote, starterFiles } from './index.ts';

describe('the starter and the ready features (023)', () => {
  it('fills the name and the idea safely, and gives the AGENTS part apart', () => {
    const { files, agents } = starterFiles({
      name: 'L\'atelier "Bois"',
      idea: 'Meubles\nsur mesure',
    });
    const site = files.find((f) => f.path === 'src/site.ts')!.content;
    expect(site).toContain(`name: "L'atelier \\"Bois\\""`);
    expect(site).toContain('fr: "Meubles\\nsur mesure"');
    expect(files.map((f) => f.path)).toContain('.gitignore');
    expect(files.map((f) => f.path)).not.toContain('AGENTS.part.md');
    expect(agents).toContain('~/.pono/features/');
    // Ready to go online from the first day (025).
    expect(files.map((f) => f.path)).toEqual(
      expect.arrayContaining([
        'server.mjs',
        'Dockerfile',
        '.dockerignore',
        'src/start.ts',
        'src/platform/errors.ts',
        'src/platform/visits.ts',
        'src/figures.ts',
      ]),
    );
    expect(new Set(files.map((f) => f.path)).size).toBe(files.length);
  });

  it('lists the ready features with what they are for, and ships their files', () => {
    expect(readyFeatures()).toEqual([
      { id: 'accounts', summary: 'sign-up, sign-in and forgotten password' },
      { id: 'audience', summary: 'count the visits, without a cookie' },
      { id: 'contact', summary: 'a contact form' },
      { id: 'database', summary: 'a Postgres database for the application' },
      { id: 'emails', summary: 'send an e-mail from the application' },
      { id: 'errors', summary: 'tell Pono what breaks online' },
      { id: 'feedback', summary: '« Give feedback », on every page' },
      { id: 'figures', summary: "tell the application's own figures" },
      { id: 'hosting', summary: 'put the application online' },
      { id: 'payments', summary: 'take payments through the account chosen in Pono' },
      {
        id: 'visits',
        summary: 'count the visits in the application itself, for its own figures',
      },
    ]);
    const paths = readyFeatureFiles().map((f) => f.path);
    expect(paths).toContain('.pono/features/contact/files/src/routes/contact.tsx');
    expect(paths).toContain('.pono/features/emails/README.md');
    expect(readyFeaturesNote()).toContain('contact (a contact form)');
  });

  // C1: the application a person gets installs, passes its tests and types, and builds, with every
  // ready feature copied in.
  it('installs, tests, types and builds with every ready feature', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pono-starter-'));
    try {
      for (const file of starterFiles({ name: 'Essai', idea: 'Un essai' }).files) {
        mkdirSync(dirname(join(dir, file.path)), { recursive: true });
        writeFileSync(join(dir, file.path), file.content);
      }
      for (const { id } of readyFeatures())
        cpSync(join(import.meta.dirname, 'catalog/features', id, 'files'), dir, {
          recursive: true,
        });
      // npm must not inherit pnpm's own settings (npm_config_*): its installer fails on them in CI.
      const database = process.env.PONO_TEST_DATABASE_URL;
      const env = {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/^(npm|pnpm)_/i.test(key)),
        ),
        ...(database ? { TEST_DATABASE_URL: database } : {}),
      };
      const run = (command: string) =>
        execSync(command, { cwd: dir, stdio: 'pipe', env }).toString();
      run('npm ci --no-audit --no-fund');
      const tests = run('npm test');
      // With a database, the tests that touch it run too: none is skipped.
      if (database) expect(tests).not.toMatch(/skipped/);
      run('npm run typecheck');
      run('npm run build');
      expect(readFileSync(join(dir, 'src/site.ts'), 'utf8')).toContain('"Essai"');
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }, 600_000);
});
