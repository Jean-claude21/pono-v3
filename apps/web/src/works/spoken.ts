/**
 * What a work says to the person. Some works answer Pono with data (the review of a spec): their
 * summary is the sentence inside it, never the braces (spec 038b).
 */
export function spoken(text: string): string {
  const bare = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  if (!bare.startsWith('{')) return text;
  try {
    const { summary } = JSON.parse(bare) as { summary?: unknown };
    return typeof summary === 'string' && summary.trim() ? summary : text;
  } catch {
    return text;
  }
}
