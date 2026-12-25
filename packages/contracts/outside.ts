/** Without what could name or open something: addresses, tokens, long numbers, parameters. */
export function clean(text: string): string {
  return text
    .replace(/[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?![\p{L}\p{N}/])/gu, '[e-mail]')
    .replace(/\/\/[^/\s:@]+:[^@\s/]+@/g, '//[…]@')
    .replace(/([?&#][\w.-]+=)[^\s&)'"]*/g, '$1[…]')
    .replace(/\b(?:sk|pk|rk|re|whsec|ghp|gho|ghs|npg|xox[a-z])[-_][\w-]{6,}/gi, '[…]')
    .replace(/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?/g, '[…]')
    .replace(/\+?\d(?:[ .-]?\d){7,}/g, '[…]')
    .replace(/\b(?=[\w-]*\d)[\w-]{32,}\b/g, '[…]');
}

/** The language of what a person wrote: French unless it reads as English. */
export function langOf(text: string): 'fr' | 'en' {
  const words = text.toLowerCase().match(/[a-zà-ÿ’']+/g) ?? [];
  const count = (list: readonly string[]) => words.filter((w) => list.includes(w)).length;
  const en = count(['the', 'and', 'for', 'with', 'of', 'to', 'a', 'my', 'where', 'their']);
  const fr = count(['le', 'la', 'les', 'et', 'pour', 'avec', 'de', 'des', 'un', 'une', 'mon']);
  return en > fr ? 'en' : 'fr';
}
