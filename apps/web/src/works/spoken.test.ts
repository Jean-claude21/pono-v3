import { describe, expect, it } from 'vitest';
import { spoken } from './spoken.ts';

describe('spoken', () => {
  it('keeps the sentence of a work that answered with data', () => {
    expect(spoken('{"summary":"Held.","lessons":[]}')).toBe('Held.');
    expect(spoken('```json\n{ "summary": "Held." }\n```')).toBe('Held.');
  });
  it('leaves every other text as it is', () => {
    for (const text of ['Done.', '{ not data', '{"items":[]}', '```ts\nx\n```'])
      expect(spoken(text)).toBe(text);
  });
});
