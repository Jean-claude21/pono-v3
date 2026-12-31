import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { askedIn, ProjectObjective, sheetFor, understand } from '@pono/contracts';
import { listMethods } from '@pono/methods';
import { mockupRequest, objectiveSheets, objectiveText, readSheet, sheetsIn } from './index.ts';

const BASE = join(import.meta.dirname, 'base');
const sheets = objectiveSheets();
const agreed = (input: Partial<ProjectObjective> = {}) =>
  ProjectObjective.parse({ sheet: 'signups', goal: 'signups', ...input });

describe('objective sheets', () => {
  it('proposes a goal, how it is counted and criteria for a page that sells a course (C1)', () => {
    const found = sheetFor(sheets, 'Une page qui vend mon cours de couture')!;
    expect(found).toMatchObject({ sure: true, sheet: { id: 'signups' } });
    const read = understand(found.sheet, [], 'fr');
    expect(read.goal.measure).toBe('app:signup_rate');
    expect(read.counts.map((c) => c.key)).toContain('signup_rate');
    expect(read.criteria.length).toBeGreaterThan(2);
  });

  it.each([
    ['Mon salon de coiffure prend des rendez-vous', 'booking'],
    ['I want an online store with delivery', 'shop'],
    ['Un SaaS avec abonnement pour les utilisateurs', 'service'],
    ['Gérer le stock de mon équipe', 'internal'],
  ])('« %s » points to %s', (idea, id) => {
    expect(sheetFor(sheets, idea)?.sheet.id).toBe(id);
  });

  it('says when no sheet knows the sentence (C5)', () => {
    expect(sheetFor(sheets, 'Zorglub bleu')).toMatchObject({ sure: false, sheet: { id: 'other' } });
  });

  it('names the tool an answer needs, and always a way that asks for nothing (C2)', () => {
    const sheet = sheets.find((s) => s.id === 'signups')!;
    const pay = understand(sheet, [undefined, { option: 1 }], 'fr');
    expect(pay.goal.id).toBe('payments');
    expect(pay.tools.map((t) => t.id)).toContain('payment');
    expect(understand(sheet, [], 'fr').tools.map((t) => t.id)).not.toContain('payment');
    for (const s of sheets)
      for (const g of s.goals) expect(g.measure, `${s.id}/${g.id}`).toMatch(/^(app|pono):/);
  });

  it('follows the goal chosen: figure, guards and what is counted (C6)', () => {
    const sheet = sheets.find((s) => s.id === 'booking')!;
    const read = understand(sheet, [], 'en', 'cancellations');
    expect(read.goal.measure).toBe('app:cancel_rate');
    expect(read.guards.map((g) => g.id)).toEqual(['no-fault', 'same-bookings']);
  });

  it('keeps what the person asked for word for word (C4)', () => {
    expect(
      askedIn('Une page pour mon cours. Le prix doit se voir tout de suite. Elle est belle.'),
    ).toEqual(['Le prix doit se voir tout de suite']);
  });

  it('has three questions at most and a known method in every sheet (C3)', async () => {
    const files = readdirSync(join(import.meta.dirname, '../methods/base'));
    expect(typeof listMethods).toBe('function');
    for (const s of sheets) {
      expect(s.questions.length).toBeLessThanOrEqual(3);
      expect(
        files.some((f) => f.endsWith(`-${s.method}.yaml`)),
        s.method,
      ).toBe(true);
    }
  });

  it('needs only a file for one more sheet (C10)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pono-sheets-'));
    try {
      for (const f of readdirSync(BASE)) writeFileSync(join(dir, f), readFileSync(join(BASE, f)));
      const one = parse(readFileSync(join(BASE, '1-signups.yaml'), 'utf8')) as object;
      const words = { fr: ['petition'], en: [] };
      writeFileSync(join(dir, '6-petition.yaml'), stringify({ ...one, id: 'petition', words }));
      const all = sheetsIn(dir);
      expect(sheetFor(all, 'Une pétition pour le parc')?.sheet.id).toBe('petition');
      expect(objectiveText(all, agreed({ sheet: 'petition' }), 'fr')).toContain('sheet: petition');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('refuses a wrong sheet and says the line (C11)', () => {
    const text = readFileSync(join(BASE, '9-other.yaml'), 'utf8');
    const line = text.split('\n').findIndex((l) => l.includes('measure: app:uses')) + 1;
    const { sheet, problems } = readSheet(
      text.replace('measure: app:uses', 'measure: app:nothing'),
    );
    expect(sheet).toBeNull();
    expect(problems.join('\n')).toContain(`line ${String(line)}, goals.0.measure`);
  });

  it('writes what was agreed for the agent, and reads back as YAML (C7)', () => {
    const text = objectiveText(
      sheets,
      agreed({
        target: 5,
        criteria: [{ text: 'Le prix : « visible »', mine: true }],
        tools: [{ for: 'Encaisser', use: 'Moneroo' }],
      }),
      'fr',
    );
    const read = parse(text) as Record<string, unknown>;
    expect(read).toMatchObject({
      sheet: 'signups',
      goal: { measure: 'app:signup_rate', target: 5 },
      criteria: [{ by: 'person', text: 'Le prix : « visible »' }],
    });
    expect(text).toContain('Moneroo');
  });

  it('asks for a mockup without base, account or payment, with the style only when given (C8, C9)', () => {
    const project = {
      name: 'Couture',
      idea: 'Vendre mon cours',
      objective: agreed({ criteria: [{ text: 'Le prix se voit', mine: true }] }),
    };
    const bare = mockupRequest(sheets, project, { photos: 0 }, 'fr');
    expect(bare.request).toContain('Pas de base de données, pas de compte');
    expect(bare.request).toContain('provisoire');
    expect(bare.criteria).toContain('Le prix se voit');
    const styled = mockupRequest(sheets, project, { photos: 2, colour: 'vert' }, 'fr');
    expect(styled.request).toContain('vert');
  });
});
