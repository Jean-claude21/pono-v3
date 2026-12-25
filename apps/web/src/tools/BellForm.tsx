import { useId, useState } from 'react';
import { Icon } from '@pono/design';
import { BELL_LEVELS, MAX_LOOP_ASK, NewBell, type WakeUpsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { bellProblem } from './labels.ts';
import { send } from './useTools.ts';

export type Bell = WakeUpsResponse['bells'][number];

const LEVEL: Record<NewBell['level'], () => string> = {
  note: m.bells_level_note,
  signal: m.bells_level_signal,
  propose: m.bells_level_propose,
  build: m.bells_level_build,
};

/** A bell written or changed: its name, how far Pono goes, and what is to be done (spec 049). */
export function BellForm({
  slug,
  bell,
  onKept,
  onCancel,
}: Readonly<{
  slug: string;
  bell: Bell | null;
  onKept: () => Promise<void>;
  onCancel: () => void;
}>) {
  const id = useId();
  const [name, setName] = useState(bell?.name ?? '');
  const [level, setLevel] = useState<NewBell['level']>(bell?.level ?? 'propose');
  const [ask, setAsk] = useState(bell?.ask ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const quiet = level === 'note' || level === 'signal';

  async function keep() {
    const wanted = NewBell.safeParse({
      name,
      level,
      ask: quiet ? '' : ask,
      paused: bell?.paused ?? false,
    });
    if (!wanted.success) return setProblem('invalid_bell');
    setBusy(true);
    const code = await send(
      bell ? 'PUT' : 'POST',
      `/v1/projects/${slug}/wake-ups/bells${bell ? `/${bell.id}` : ''}`,
      wanted.data,
    );
    setProblem(code);
    if (code) setBusy(false);
    else await onKept();
  }

  return (
    <form
      className="loop-f"
      aria-label={bell?.name ?? m.bells_new()}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void keep();
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-name`}>{m.bells_name()}</label>
        <input
          id={`${id}-name`}
          className="in-t"
          value={name}
          maxLength={60}
          placeholder={m.bells_name_example()}
          autoComplete="off"
          // The form has just taken the place of the button that opened it.
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <fieldset className="auto-f">
        <legend>{m.bells_level()}</legend>
        {BELL_LEVELS.map((one) => (
          <label key={one} className="auto-level">
            <input
              type="radio"
              name={`${id}-level`}
              checked={level === one}
              onChange={() => setLevel(one)}
            />
            <span>{LEVEL[one]()}</span>
          </label>
        ))}
        {level === 'build' ? (
          <p className="st-note">
            <a className="lnk" href={`/projects/${slug}?tab=settings#autonomy`}>
              {m.loops_windows()}
            </a>
          </p>
        ) : null}
      </fieldset>
      {quiet ? null : (
        <div className="field">
          <label htmlFor={`${id}-ask`}>{m.bells_ask()}</label>
          <textarea
            id={`${id}-ask`}
            className="in-ta"
            rows={3}
            value={ask}
            maxLength={MAX_LOOP_ASK}
            placeholder={m.bells_ask_example()}
            aria-describedby={`${id}-help`}
            onChange={(event) => setAsk(event.target.value)}
          />
          <p id={`${id}-help`} className="st-note">
            {m.bells_ask_help()}
          </p>
        </div>
      )}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{bellProblem(problem)}</span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy}>
          {bell ? m.bells_save() : m.bells_keep()}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          {m.bells_cancel()}
        </button>
      </div>
    </form>
  );
}
