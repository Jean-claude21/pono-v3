import type { ReactNode } from 'react';

/** Inline marks an agent writes: **bold** and `code`. Everything else stays text. */
function inline(text: string, key: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    const token = match[0];
    parts.push(
      token.startsWith('**') ? (
        <strong key={`${key}-${i}`}>{inline(token.slice(2, -2), `${key}-${i++}`)}</strong>
      ) : (
        <code key={`${key}-${i++}`}>{token.slice(1, -1)}</code>
      ),
    );
    last = at + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/**
 * The agent's words as it wrote them: paragraphs, lists, headings, bold and code. Built from
 * React elements only, so nothing the agent writes is ever read as HTML.
 */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) {
      const k = `p${blocks.length}`;
      blocks.push(<p key={k}>{inline(paragraph.join(' '), k)}</p>);
      paragraph = [];
    }
    if (list.length) {
      const k = `l${blocks.length}`;
      blocks.push(
        <ul key={k}>
          {list.map((item, i) => (
            <li key={i}>{inline(item, `${k}-${i}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const bullet = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (bullet) {
      if (paragraph.length) flush();
      list.push(bullet[1]!);
    } else if (heading) {
      flush();
      const k = `h${blocks.length}`;
      blocks.push(
        <p key={k}>
          <strong>{inline(heading[1]!, k)}</strong>
        </p>,
      );
    } else {
      if (list.length) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return <div className={className ? `md ${className}` : 'md'}>{blocks}</div>;
}
