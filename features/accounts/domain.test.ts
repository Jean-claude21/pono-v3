import { describe, expect, it } from 'vitest';
import { mayEnter, needsTerms, roleFor, sessionExpiry, TERMS_VERSION } from './domain.ts';

describe('accounts domain', () => {
  it('gives the admin role only to listed logins, whatever the case', () => {
    expect(roleFor('Ada', ['ada', 'bob'])).toBe('admin');
    expect(roleFor('eve', ['ada'])).toBe('member');
    expect(roleFor('ada', [])).toBe('member');
  });

  it('lets in everyone without a list, then only the listed and the admins (059: C5)', () => {
    expect(mayEnter('eve', [], ['ada'])).toBe(true);
    expect(mayEnter('Bob', ['bob'], ['ada'])).toBe(true);
    expect(mayEnter('ADA', ['bob'], ['ada'])).toBe(true);
    expect(mayEnter('eve', ['bob'], ['ada'])).toBe(false);
  });

  it('asks for the terms until the current version is accepted', () => {
    expect(needsTerms({ termsVersion: null })).toBe(true);
    expect(needsTerms({ termsVersion: '2000-01-01' })).toBe(true);
    expect(needsTerms({ termsVersion: TERMS_VERSION })).toBe(false);
  });

  it('opens a session for 30 days', () => {
    expect(sessionExpiry(new Date('2026-01-01T00:00:00Z')).toISOString()).toBe(
      '2026-01-31T00:00:00.000Z',
    );
  });
});
