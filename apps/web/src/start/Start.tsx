import { useEffect, useRef, useState } from 'react';
import type { ObjectiveSheet, ObjectivesResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Ask } from './Ask.tsx';
import { Brief } from './Brief.tsx';
import {
  advised,
  answered,
  EMPTY,
  nextQuestion,
  objectiveOf,
  readDraft,
  sheetOf,
  type Draft,
} from './draft.ts';
import { opened, preview, useDatabase, type Means } from './opened.tsx';
import { Tell } from './Tell.tsx';

const KEY = 'pono_start';
const STEPS = [
  { key: 'tell', label: m.start_step_tell },
  { key: 'ask', label: m.start_step_ask },
  { key: 'check', label: m.start_step_check },
  { key: 'touch', label: m.start_step_touch },
] as const;

function useSheets() {
  const [sheets, setSheets] = useState<ObjectiveSheet[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetch('/v1/objectives', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<ObjectivesResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (!live) return;
        setFailed(!read);
        if (read) setSheets(read.sheets);
      });
    return () => {
      live = false;
    };
  }, [tries]);
  return { sheets, failed, again: () => setTries((n) => n + 1) };
}

/** From a sentence to a project: tell, answer, correct, then touch a mockup (spec 072). */
export function Start({ tools, stack }: Readonly<Means>) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  /** The question looked at again; null: the first one without an answer, also after a reload. */
  const [seen, setSeen] = useState<number | null>(null);
  const { sheets, failed, again } = useSheets();
  const [database, setDatabase] = useDatabase(stack);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    try {
      const kept = sessionStorage.getItem(KEY);
      if (kept) setDraft({ ...EMPTY, ...(JSON.parse(kept) as Partial<Draft>) });
    } catch {
      // Nothing kept, or unreadable: start again from an empty page.
    }
  }, []);
  const change = (next: Draft) => {
    if (next.step !== draft.step) moved.current = true;
    setDraft(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Without storage a reload starts again.
    }
  };
  const lang = getLocale();
  const found = sheets ? sheetOf(draft, sheets) : null;
  const at = seen ?? (found && nextQuestion(draft, found.sheet)) ?? 0;
  const go = (index: number | null) => {
    moved.current = true;
    setSeen(index);
  };

  // The step's title takes the focus, so that a keyboard or a screen reader follows.
  useEffect(() => {
    if (moved.current) top.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [draft.step, at]);

  async function create() {
    if (!found) return;
    setBusy(true);
    setProblem(null);
    const code = await opened(
      await sendJson('POST', '/v1/projects', {
        name: readDraft(draft, found.sheet, lang).name,
        idea: draft.idea,
        level: draft.level,
        starter: draft.starter,
        database,
        objective: objectiveOf(draft, found.sheet, lang),
      }).catch(() => null),
    );
    if (!code) {
      sessionStorage.removeItem(KEY);
      return;
    }
    setBusy(false);
    setProblem(code);
  }

  const current = STEPS.findIndex((s) => s.key === draft.step);
  const step = found ? draft.step : 'tell';
  return (
    <div className="stack start" ref={top}>
      <ol className="stps" aria-label={m.start_steps()}>
        {STEPS.map((s, i) => (
          <li key={s.key} aria-current={i === current ? 'step' : undefined}>
            {i < current && !busy ? (
              <button
                type="button"
                onClick={() => {
                  go(0);
                  change({ ...draft, step: s.key as Draft['step'] });
                }}
              >
                {s.label()}
              </button>
            ) : (
              <span>{s.label()}</span>
            )}
          </li>
        ))}
      </ol>
      {step === 'tell' || !found ? (
        <Tell
          idea={draft.idea}
          failed={failed}
          waiting={draft.step !== 'tell' && !sheets}
          onAgain={again}
          onIdea={(idea) => change({ ...draft, idea })}
          onGo={() => {
            const next = sheets && sheetOf({ ...draft, sheet: null }, sheets);
            if (!next) return again();
            // Another sentence may point to another sheet: its questions are asked again.
            const same = found && next.sheet.id === found.sheet.id;
            go(same && nextQuestion(draft, next.sheet) === null ? 0 : null);
            change({
              ...draft,
              ...(same ? {} : { sheet: null, answers: [], goal: null, criteria: null }),
              step: 'ask',
            });
          }}
        />
      ) : step === 'ask' ? (
        <Ask
          draft={draft}
          sheet={found.sheet}
          sure={found.sure}
          sheets={sheets ?? []}
          at={at}
          lang={lang}
          onSheet={(id) =>
            change({ ...draft, sheet: id, answers: [], goal: null, criteria: null, dropped: [] })
          }
          onAnswer={(answer) => {
            const next = answered(draft, found.sheet, at, answer);
            go(null);
            change(next);
          }}
          onBack={at ? () => go(at - 1) : null}
          onSkip={() => change(advised(draft, found.sheet))}
        />
      ) : (
        <Brief
          draft={draft}
          sheet={found.sheet}
          lang={lang}
          tools={tools}
          stack={stack}
          slug={preview(readDraft(draft, found.sheet, lang).name)}
          database={database}
          onDatabase={setDatabase}
          onChange={change}
          onAsk={() => {
            go(0);
            change({ ...draft, step: 'ask' });
          }}
          busy={busy}
          problem={problem}
          onCreate={() => void create()}
        />
      )}
    </div>
  );
}
