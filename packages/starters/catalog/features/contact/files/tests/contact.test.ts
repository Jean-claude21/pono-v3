import { describe, expect, it } from 'vitest';
import { checkContact } from '../src/features/contact/domain.ts';

describe('contact', () => {
  it('checks each field before anything is sent', () => {
    expect(checkContact({ name: '', email: 'a@b.fr', message: 'Hello there' })).toEqual({
      ok: false,
      problem: 'name',
    });
    expect(checkContact({ name: 'Ada', email: 'nope', message: 'Hello there' })).toEqual({
      ok: false,
      problem: 'email',
    });
    expect(checkContact({ name: 'Ada', email: 'a@b.fr', message: 'Hi' })).toEqual({
      ok: false,
      problem: 'message',
    });
    expect(checkContact({ name: ' Ada ', email: 'a@b.fr', message: 'Hello there' })).toEqual({
      ok: true,
      value: { name: 'Ada', email: 'a@b.fr', message: 'Hello there' },
    });
  });
});
