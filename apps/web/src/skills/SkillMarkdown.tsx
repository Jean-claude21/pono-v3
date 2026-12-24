import { Fragment, useMemo, type ReactNode } from 'react';
import { lexer, type Token, type Tokens } from 'marked';
import type { SkillFile } from '@pono/contracts';
import { fileNamed, pictureAddress } from './draft.ts';

const ENTITY: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: '\u00a0',
};
const plain = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITY[name]!);
/** Deeper than any text a person writes: shown as it is typed. */
const DEEPEST = 24;

/**
 * A text of a skill, laid out. Its parts become elements one by one: HTML found in it is shown as
 * text, never run, and only web addresses become links (spec 055).
 */
export function SkillMarkdown({
  file,
  files,
  onOpen,
}: Readonly<{ file: SkillFile; files: readonly SkillFile[]; onOpen: (path: string) => void }>) {
  const tokens = useMemo(() => {
    try {
      return lexer(file.content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ''));
    } catch {
      return null;
    }
  }, [file.content]);

  const named = (said: string, children: ReactNode) => {
    const found = fileNamed(files, file.path, said);
    return found ? (
      <button type="button" className="mdf" onClick={() => onOpen(found.path)}>
        {children}
      </button>
    ) : null;
  };
  const all = (list: readonly Token[] | undefined, depth: number): ReactNode =>
    list?.map((token, i) => <Fragment key={i}>{one(token, depth + 1)}</Fragment>);

  function one(token: Token, depth: number): ReactNode {
    if (depth > DEEPEST) return token.raw;
    const inside = () => all((token as { tokens?: Token[] }).tokens, depth);
    switch (token.type) {
      case 'space':
      case 'def':
      case 'checkbox':
        return null;
      case 'heading': {
        const Heading = `h${Math.min((token as Tokens.Heading).depth + 1, 6)}` as 'h2';
        return <Heading>{inside()}</Heading>;
      }
      case 'paragraph':
        return <p>{inside()}</p>;
      case 'blockquote':
        return <blockquote>{inside()}</blockquote>;
      case 'hr':
        return <hr />;
      case 'br':
        return <br />;
      case 'strong':
        return <strong>{inside()}</strong>;
      case 'em':
        return <em>{inside()}</em>;
      case 'del':
        return <del>{inside()}</del>;
      case 'code':
        return <pre tabIndex={0}>{(token as Tokens.Code).text}</pre>;
      case 'codespan': {
        const { text } = token as Tokens.Codespan;
        return named(text, <code>{text}</code>) ?? <code>{text}</code>;
      }
      case 'list': {
        const { ordered, start, items } = token as Tokens.List;
        const lines = items.map((item, i) => (
          <li key={i}>
            {item.task ? (item.checked ? '☑ ' : '☐ ') : null}
            {all(item.tokens, depth)}
          </li>
        ));
        return ordered ? <ol start={Number(start) || 1}>{lines}</ol> : <ul>{lines}</ul>;
      }
      case 'table': {
        const { header, rows } = token as Tokens.Table;
        return (
          <div className="mdt" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {header.map((cell, i) => (
                    <th key={i}>{all(cell.tokens, depth)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{all(cell.tokens, depth)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      case 'link': {
        const { href } = token as Tokens.Link;
        if (/^https?:\/\//i.test(href))
          return (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {inside()}
            </a>
          );
        return named(href, inside()) ?? inside();
      }
      case 'image': {
        // A picture of the skill only: one from elsewhere would tell its site who reads.
        const { href, text } = token as Tokens.Image;
        const found = fileNamed(files, file.path, href);
        return found?.encoding ? <img src={pictureAddress(found)} alt={text} /> : text || href;
      }
      case 'escape':
        return (token as Tokens.Escape).text;
      case 'text': {
        const { tokens: more, text } = token as Tokens.Text;
        return more ? all(more, depth) : plain(text);
      }
      default:
        return token.raw;
    }
  }

  return tokens ? (
    <article className="mdx">{all(tokens, 0)}</article>
  ) : (
    <pre className="skx" tabIndex={0}>
      {file.content}
    </pre>
  );
}
