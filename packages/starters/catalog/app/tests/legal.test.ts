import { describe, expect, it } from 'vitest';
import { availableLegalPages } from '../src/features/legal/domain.ts';
import { legalSections } from '../src/features/legal/texts.ts';
import type { Site } from '../src/site.ts';

// A fictive site of its own: the project's real facts (its data, its cookies) never change this test.
const facts: Site = {
  name: 'Atelier',
  description: { fr: 'Un atelier', en: 'A workshop' },
  publisher: { name: 'Atelier', address: '1 rue Haute', email: 'bonjour@atelier.test' },
  host: { name: 'Host', address: '2 rue Basse' },
  processors: [],
  dataUses: [],
  cookies: [
    {
      name: 'lang',
      purpose: { fr: 'garder la langue choisie', en: 'keep the chosen language' },
      duration: { fr: 'un an', en: 'one year' },
    },
  ],
  legalUpdated: '2026-12-20',
};

describe('legal pages', () => {
  it('exist only when their facts are given', () => {
    expect(
      availableLegalPages({ ...facts, publisher: { name: '', address: '', email: '' } }),
    ).toEqual([]);
    expect(availableLegalPages({ ...facts, host: { name: '', address: '' } })).toEqual([
      'privacy',
      'terms',
    ]);
    expect(availableLegalPages(facts)).toEqual(['notice', 'privacy', 'terms']);
  });

  it('say only what the facts say', () => {
    const privacy = legalSections('privacy', facts, 'fr')
      .flatMap((s) => s.lines)
      .join('\n');
    expect(privacy).toContain('Ce site ne collecte aucune donnée personnelle.');
    expect(privacy).toContain('« lang »');
    expect(privacy).toContain('bonjour@atelier.test');
    expect(privacy).not.toMatch(/compléter|TODO|lorem/i);
    const en = legalSections('notice', facts, 'en').flatMap((s) => s.lines);
    expect(en).toContain('2 rue Basse');
  });

  it('says who counts the visits, only when somebody does', () => {
    const said = (audience: { name: string; host: string } | null) =>
      legalSections('privacy', { ...facts, dataUses: [], processors: [] }, 'en', audience)
        .flatMap((s) => [s.title, ...s.lines])
        .join('\n');
    expect(said(null)).toContain('This site collects no personal data.');
    const counted = said({ name: 'Umami', host: 'stats.example' });
    expect(counted).toContain('Umami (stats.example), without a cookie');
    expect(counted).not.toMatch(/collects no personal data|No third-party service/);
  });
});
