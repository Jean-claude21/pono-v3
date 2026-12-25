import { useState } from 'react';
import type { SpecResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { workProblem } from '@/works/labels.ts';
import { judgedOf } from './Criteria.tsx';
import { seriousOf } from '@/specs/Steps.tsx';
import { gateNote } from './labels.ts';

export type Answer = 'yes' | 'change' | 'abandon';

const PROBLEM: Record<string, () => string> = {
  decision_not_allowed: m.specs_error_not_allowed,
  invalid_date: m.board_date_wrong,
};

/** The person's word on a spec, sent the same way from its page and from the board (specs 009, 053). */
export function useDecision(id: string, changed: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function act(route: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/specs/${id}/${route}`, body).catch(() => null);
    if (!response?.ok) {
      const code = (
        (await response?.json().catch(() => null)) as { error?: { code?: string } } | null
      )?.error?.code;
      setBusy(false);
      setProblem(response ? (PROBLEM[code ?? '']?.() ?? workProblem(code)) : m.error_network());
      return false;
    }
    await changed();
    setBusy(false);
    return true;
  }
  const decide = (answer: Answer, comment?: string) =>
    act('decide', { answer, ...(comment ? { comment } : {}) });
  return { act, decide, busy, problem, setProblem };
}

/** Which answers a spec takes now, and which one comes first. */
export function answersOf(spec: SpecResponse) {
  const canYes = spec.gate === 'validate' || spec.gate === 'review';
  const doubts = judgedOf(spec).filter((item) => item.verdict !== 'pass');
  return {
    canYes,
    canChange: canYes || spec.gate === 'stuck',
    doubts,
    /** A failed criterion or a serious problem puts the change first; « yes » stays possible (Pono advises). */
    changeFirst:
      spec.gate === 'stuck' ||
      Boolean(spec.failure) ||
      doubts.some((d) => d.verdict === 'fail') ||
      seriousOf(spec).length > 0,
  };
}

/** What was understood of an answer, once it is taken. */
export const notedText = (answer: Answer, spec: SpecResponse): string =>
  answer === 'abandon'
    ? m.spec_noted_abandon()
    : answer === 'change'
      ? m.spec_noted_change()
      : spec.state === 'on_staging'
        ? m.spec_noted_kept()
        : (gateNote(spec) ?? m.spec_noted_build());
