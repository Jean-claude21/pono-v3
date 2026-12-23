import { describe, expect, it, vi } from 'vitest';

vi.mock('@/paraglide/messages.js', () => ({
  key_mail_api: () => 'Key to send e-mails',
  key_mail_from: () => 'Address that sends e-mails',
}));
const { decisionsOf, decisionTitle, nextDecision } = await import('./waiting.ts');

const item = (
  kind: 'validate' | 'review' | 'stuck' | 'limit' | 'secret',
  slug: string,
  subject: string,
  minute: number,
) => ({
  kind,
  project: { slug, name: slug },
  subject,
  verdict: null,
  since: new Date(Date.UTC(2026, 11, 22, 10, minute)).toISOString(),
  resumesAt: null,
  held: null,
  path: kind === 'secret' ? `/projects/${slug}?tab=tools` : `/projects/${slug}/specs/${subject}`,
});

describe('decisions of the person (spec 038b)', () => {
  const items = [
    item('review', 'shop', '019', 1),
    item('secret', 'site', 'MAIL_API_KEY', 5),
    item('secret', 'site', 'MAIL_FROM', 6),
    item('secret', 'site', 'MAIL_FROM', 7),
    item('stuck', 'club', '003', 8),
    item('validate', 'shop', '023', 9),
  ];
  const all = decisionsOf(items);

  it('puts what does not work first and makes one decision of a project’s keys', () => {
    expect(all.map((d) => d.subject)).toEqual(['MAIL_API_KEY', '003', '019', '023']);
    expect(all[0]!.names).toEqual(['MAIL_API_KEY', 'MAIL_FROM']);
    expect(items[1]!.subject).toBe('MAIL_API_KEY');
  });

  it('puts a repair of the live site before the older reviews (028)', () => {
    const repair = { ...item('validate', 'shop', '024', 10), repairs: true };
    expect(decisionsOf([items[0]!, repair]).map((d) => d.subject)).toEqual(['024', '019']);
  });

  it('names known keys in plain words and keeps an unknown name', () => {
    expect(decisionTitle(all[0]!)).toBe('Key to send e-mails, Address that sends e-mails');
    expect(decisionTitle({ names: ['MAPS_API_KEY'], subject: '' })).toBe('MAPS_API_KEY');
  });

  it('goes on in the same project, then by order, never back to the one answered', () => {
    const next = nextDecision(all, 'shop', '/projects/shop/specs/019')!;
    expect(next.subject).toBe('023');
    const rest = all.filter((d) => d.project.slug !== 'shop');
    expect(nextDecision(rest, 'shop', '/projects/shop/specs/023')!.kind).toBe('secret');
    expect(nextDecision(rest, 'site', '/projects/site')!.subject).toBe('003');
    expect(nextDecision([], 'shop', '/x')).toBeNull();
  });
});
