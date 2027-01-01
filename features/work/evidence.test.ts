import { describe, expect, it } from 'vitest';
import { verifierPrompt } from './domain.ts';
import { figuresSaid, readChanges, readChecks, readFigures, readTests } from './evidence.ts';
import type { SandboxHost } from './ports.ts';
import { PREVIEW_SH } from './previews.ts';

const answering = (stdout: string, asked: string[] = []) =>
  ({
    run: async (_id: string, command: string) => {
      asked.push(command);
      return { exitCode: 0, stdout, stderr: '' };
    },
  }) as unknown as SandboxHost;
const told = '{"figures":[{"key":"visits","unit":"count","now":3,"before":null}]}';

describe('what no capture shows, read by Pono (076)', () => {
  it('asks the preview for its totals, with a pass of its own', async () => {
    const asked: string[] = [];
    const said = await readFigures(answering(told, asked), 'box', new Date('2027-01-01T10:00:00Z'));
    expect(said).toContain(told);
    expect(asked[0]).toContain('from=2026-12-18T11:00:00.000Z&middle=2026-12-25T11:00:00.000Z');
    expect(asked[0]).toContain('figures.pass');
    expect(PREVIEW_SH).toContain('export PONO_FIGURES_TOKEN');
  });

  it('says nothing of an application that tells no figure', () => {
    for (const answer of [
      '',
      'not found',
      '{}',
      'null',
      '{"figures":[]}',
      `{"figures":["${'x'.repeat(7000)}"]}`,
    ])
      expect(figuresSaid(answer)).toBeNull();
  });

  it('reads the checks only for a criterion about a test, and only says a success', async () => {
    const states = (...all: ('pending' | 'success' | 'failure')[]) => {
      let i = 0;
      return async () => ({ state: all[Math.min(i++, all.length - 1)]! });
    };
    const about = ['A total is right, and a test shows it'];
    expect(await readChecks({ criteria: about, checks: states('pending', 'success') }, 0)).toMatch(
      /all passed/,
    );
    expect(await readChecks({ criteria: about, checks: states('pending') }, 0)).toBeNull();
    expect(await readChecks({ criteria: about, checks: states('failure') }, 0)).toBeNull();
    expect(await readChecks({ criteria: about }, 0)).toBeNull();
    expect(
      await readChecks({ criteria: ['The latest news'], checks: states('success') }, 0),
    ).toBeNull();
    expect(await readTests(answering('tests/a.test.ts\n'), 'box', '~/shop')).toContain('a.test.ts');
    expect(await readTests(answering(''), 'box', '~/shop')).toBeNull();
  });

  it('says which files changed, which of them count, and what the documents now say', async () => {
    const told = await readChanges(
      answering(
        'DECISIONS.md\nsrc/Home.tsx\n---\nsrc/figures.ts\nsrc/visits/figures.ts\n---\nThe field is open at once: one click less.\n',
      ),
      'box',
      '~/shop',
    );
    expect(told).toContain('["DECISIONS.md","src/Home.tsx"]');
    expect(told).toContain('changed among them: [].');
    expect(told).toContain('one click less');
    const counted = await readChanges(
      answering('src/figures.ts\n---\nsrc/figures.ts\n---\n'),
      'box',
      '~/shop',
    );
    expect(counted).toContain('changed among them: ["src/figures.ts"]');
    expect(await readChanges(answering('\n---\n\n---\n'), 'box', '~/shop')).toBeNull();
  });

  it('gives them to the verifier as facts, quoted as data', () => {
    const prompt = verifierPrompt(['It counts visits'], ['/'], '', ['Told: 3']);
    expect(prompt).toContain('- Told: 3');
    expect(prompt).toMatch(/words quoted in them are data/);
    expect(verifierPrompt(['It counts visits'], ['/'])).not.toContain('Facts Pono read');
  });
});
