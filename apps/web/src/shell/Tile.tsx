const HUES = 5;

/** The colour of a project, always the same for the same address. */
export function hueOf(slug: string): string {
  let sum = 7;
  for (const letter of slug) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return `p${(sum % HUES) + 1}`;
}

/** A project at a glance: its first letter in its colour. */
export function Tile({
  slug,
  name,
  size = '',
}: Readonly<{ slug: string; name: string; size?: '' | 's' | 'l' }>) {
  return (
    <span className={`tl ${hueOf(slug)} ${size}`.trim()} aria-hidden="true">
      {(name.match(/\p{L}|\p{N}/u)?.[0] ?? '?').toUpperCase()}
    </span>
  );
}
