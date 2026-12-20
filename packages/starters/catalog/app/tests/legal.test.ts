import { describe, expect, it } from 'vitest';
import { availableLegalPages } from '../src/features/legal/domain.ts';
import { legalSections } from '../src/features/legal/texts.ts';
import { site } from '../src/site.ts';

const facts = {
  ...site,
  publisher: { name: 'Atelier', address: '1 rue Haute', email: 'bonjour@atelier.test' },
  host: { name: 'Host', address: '2 rue Basse' },
  legalUpdated: '2026-12-20',
};

describe('legal pages', () => {
  it('exist only when their facts are given', () => {
    expect(
      availableLegalPages({ ...site, publisher: { name: '', address: '', email: '' } }),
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
});
