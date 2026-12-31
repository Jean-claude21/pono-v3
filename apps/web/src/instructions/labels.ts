import type { InstructionView } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { WORK_FAILURE, WORK_PROBLEM } from '@/works/labels.ts';

export const KIND_LABEL = {
  watch: m.instr_kind_watch,
  use: m.instr_kind_use,
  always: m.instr_kind_always,
} as const;

/** Where a sentence is: its colour, and the word beside it. */
export const STATE: Record<InstructionView['state'], { label: () => string; tone: string }> = {
  reading: { label: m.instr_state_reading, tone: 'state' },
  unread: { label: m.instr_state_unread, tone: 'state bad' },
  asked: { label: m.instr_state_asked, tone: 'state wait' },
  on: { label: m.instr_state_on, tone: 'state ok' },
  paused: { label: m.instr_state_paused, tone: 'state idle' },
  needs_link: { label: m.instr_state_needs_link, tone: 'state wait' },
  needs_choice: { label: m.instr_state_needs_choice, tone: 'state wait' },
  needs_live: { label: m.instr_state_needs_live, tone: 'state idle' },
  needs_figure: { label: m.instr_state_needs_figure, tone: 'state idle' },
};

/** Why the agent could not read: a code of its work; else its own words. */
export const whyNot = (why: string): string =>
  why === 'busy' ? m.instr_busy() : ((WORK_FAILURE[why] ?? WORK_PROBLEM[why])?.() ?? why);

const PROBLEM: Record<string, () => string> = {
  invalid_instruction: m.instr_problem_invalid,
  instruction_answer: m.instr_problem_answer,
  instruction_unread: m.instr_problem_unread,
  instructions_full: m.instr_problem_full,
  not_found: m.instr_problem_gone,
};
export const instructionProblem = (code: string): string =>
  (PROBLEM[code] ?? m.release_problem_other)();
