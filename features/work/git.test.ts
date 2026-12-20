import { describe, expect, it } from 'vitest';
import { readyFeatureFiles, starterFiles } from '@pono/starters';
import { checkChanges, nextBranch, prTitle, secretsIn, slugOf } from './git.ts';

describe('branch names (C1)', () => {
  it('takes the next number after branches and specs, with a short ASCII slug', () => {
    expect(nextBranch([], 'Ajoute une page Contact avec formulaire')).toBe(
      '001-ajoute-une-page-contact',
    );
    expect(
      nextBranch(
        ['refs/heads/main', 'refs/heads/staging', '002-old', 'specs/007-x', '003-y'],
        'Écris les pages légales',
      ),
    ).toBe('008-ecris-les-pages-legales');
    expect(slugOf('!!!')).toBe('change');
    expect(slugOf('a b c')).toBe('change');
    expect(slugOf('Mettre à jour le README et les tests unitaires du module')).toMatch(
      /^[a-z0-9-]{1,32}$/,
    );
  });
});

describe('pull request title', () => {
  it('keeps the first sentence, 72 characters at most', () => {
    expect(prTitle('Ajoute une page index.html sobre. Ajoute aussi db/visites.mjs')).toBe(
      'Ajoute une page index.html sobre',
    );
    expect(prTitle('Corrige le menu\net le pied de page')).toBe('Corrige le menu');
    expect(prTitle('x'.repeat(100))).toHaveLength(72);
  });
});

describe('checks before pushing (C2)', () => {
  const diff = (path: string, ...lines: string[]) =>
    [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      '@@ -0,0 +1 @@',
      ...lines,
    ].join('\n');

  it('refuses CI files of any code host', () => {
    expect(
      checkChanges({
        paths: ['src/a.ts', '.gitea/workflows/ci.yml', '.forgejo/workflows/x.yml'],
        diff: '',
        bytes: 10,
      }),
    ).toEqual([
      { rule: 'ci', path: '.gitea/workflows/ci.yml' },
      { rule: 'ci', path: '.forgejo/workflows/x.yml' },
    ]);
  });

  it('finds each kind of secret on added lines, never removed ones, and names no value', () => {
    const samples: [string, string][] = [
      [`const t = "sk-ant-oat01-${'a'.repeat(40)}"`, 'model_token'],
      [`MODEL_KEY=sk-proj-${'b'.repeat(40)}`, 'model_token'],
      [`pass: pono-pass-${'c'.repeat(43)}`, 'pono_pass'],
      [`token = "ghs_${'d'.repeat(36)}"`, 'code_host_token'],
      ['-----BEGIN RSA PRIVATE KEY-----', 'private_key'],
      ['DATABASE_URL=postgres://app_owner:npg_secretvalue@db.example.test/db', 'database_url'],
      // Built in two parts: no complete fake key sits in the code (the secret scanner of the CI).
      [`key ${'AKIA'}${'ABCDEFGHIJKLMNOP'}`, 'cloud_key'],
    ];
    for (const [line, rule] of samples) {
      const found = secretsIn(diff('src/a.ts', `+${line}`));
      expect(found, line).toEqual([{ path: 'src/a.ts', rule }]);
      expect(JSON.stringify(found)).not.toContain(line.slice(-10));
    }
    expect(secretsIn(diff('src/a.ts', `-const t = "sk-ant-oat01-${'a'.repeat(40)}"`))).toEqual([]);
    expect(
      secretsIn(diff('a.md', '+Ton token reste chez Pono; use process.env.DATABASE_URL')),
    ).toEqual([]);
    expect(secretsIn(diff('a.md', '+postgres://localhost/test'))).toEqual([]);
    expect(
      secretsIn(diff('cfg.ts', '+const p = "n0t-so-s3cret-branch"'), ['n0t-so-s3cret-branch']),
    ).toEqual([{ path: 'cfg.ts', rule: 'known_secret' }]);
  });

  it('limits the size', () => {
    expect(checkChanges({ paths: [], diff: '', bytes: 60 * 1024 * 1024 })).toEqual([
      { rule: 'size', bytes: 60 * 1024 * 1024 },
    ]);
  });
});

// 023b: the agent copies the starter's files as they are; Pono's own push guard must accept them.
describe('starter and ready features', () => {
  it('pass the push guard', () => {
    const files = [
      ...starterFiles({ name: 'Essai', idea: 'Un essai' }).files,
      ...readyFeatureFiles(),
    ];
    const diff = files
      .map(
        (f) =>
          `+++ b/${f.path}\n${f.content
            .split('\n')
            .map((l) => `+${l}`)
            .join('\n')}`,
      )
      .join('\n');
    expect(secretsIn(diff)).toEqual([]);
  });
});
