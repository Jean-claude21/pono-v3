import { useEffect, useState } from 'react';
import { BRANDS, CODE_BRAND, Icon } from '@pono/design';
import type { SpecFilesResponse, SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

const STATE: Partial<Record<SpecFilesResponse['files'][number]['state'], () => string>> = {
  added: m.board_file_added,
  removed: m.board_file_removed,
  renamed: m.board_file_renamed,
};
const tone = (line: string) =>
  line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : line.startsWith('@@') ? 'at' : '';

/** What the spec changes in the code, read at the code host when this is opened (spec 053). */
export function Code({ spec, live }: Readonly<{ spec: SpecResponse; live: boolean }>) {
  const [read, setRead] = useState<SpecFilesResponse | null | 'failed'>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const pr = spec.prNumber;
  useEffect(() => {
    if (!pr) return;
    let there = true;
    void fetch(`/v1/specs/${spec.id}/files`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as SpecFilesResponse) : ('failed' as const)))
      .catch(() => 'failed' as const)
      .then((value) => {
        if (there) setRead(value);
      });
    return () => {
      there = false;
    };
  }, [spec.id, pr, spec.updatedAt]);
  if (!pr)
    return (
      <p className="st-note">
        {spec.state === 'proposed' || spec.state === 'validated'
          ? m.board_no_code()
          : m.board_no_pr()}
      </p>
    );
  const host = BRANDS[CODE_BRAND];
  return (
    <>
      {read === null ? (
        <p className="st-note" role="status">
          {m.board_files_loading()}
        </p>
      ) : read === 'failed' ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{m.board_files_failed()}</span>
        </p>
      ) : read.files.length ? (
        <ul className="kfiles">
          {read.files.map((file) => (
            <li key={file.path}>
              <button
                type="button"
                aria-expanded={open === file.path}
                onClick={() => setOpen(open === file.path ? null : file.path)}
              >
                <span>
                  {file.path}
                  {STATE[file.state] ? <em> {STATE[file.state]!()}</em> : null}
                </span>
                <span className="num add">+{file.added}</span>
                <span className="num del">−{file.removed}</span>
              </button>
              {open !== file.path ? null : file.patch === null ? (
                <p className="st-note">{m.board_file_no_patch()}</p>
              ) : (
                <pre className="k-patch" tabIndex={0} aria-label={file.path}>
                  {file.patch.split('\n').map((line, i) => (
                    <span key={i} className={tone(line)}>
                      {`${line}\n`}
                    </span>
                  ))}
                </pre>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="st-note">{m.board_files_none()}</p>
      )}
      {read && read !== 'failed' && read.more ? (
        <p className="st-note">{m.board_files_more()}</p>
      ) : null}
      <div className="acts">
        {spec.prUrl ? (
          <a className="btn" href={spec.prUrl} target="_blank" rel="noreferrer">
            {host ? <Icon name={host.icon} /> : null}
            {m.board_pr({ number: String(pr) })}
          </a>
        ) : null}
        {spec.state === 'in_progress' || spec.state === 'to_review' ? (
          <button
            type="button"
            className="btn"
            aria-expanded={mine}
            onClick={() => setMine((on) => !on)}
          >
            {m.board_take_over()}
          </button>
        ) : null}
      </div>
      {mine ? (
        <div className="k-mine">
          <p className="msg">{live ? m.board_take_over_live() : m.board_take_over_text()}</p>
          <pre tabIndex={0} aria-label={m.board_take_over()}>
            {`git fetch origin\ngit switch ${spec.branch}`}
          </pre>
        </div>
      ) : null}
    </>
  );
}
