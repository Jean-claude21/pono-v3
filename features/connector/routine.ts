/**
 * The routine of the person's own assistant (spec 036): a scheduled task of ChatGPT, Claude or
 * Codex that calls Pono. Pono never sets one up in her place and never suggests an hour.
 */
export const ROUTINE_TEXT =
  'Call the Pono tool « routine » with run: true and do only what it answers. Never say « yes » in my place, never launch a spec, never go live or go back, never delete anything. When it says there is nothing to do, stop. At the end, tell me in two sentences what you prepared.';

/** The answer when the person asks for a routine: the text to paste, and how it behaves. */
export const routineSetup = (): string =>
  [
    "Set up a scheduled task in the person's own assistant (this one if it has them), with this text exactly:",
    '',
    ROUTINE_TEXT,
    '',
    'Ask the person when it should run; never suggest or name a time of day. The task needs access to the Pono connector.',
    "At each run, it prepares the next ready spec of each project's plan. What happens then follows the person's setting in Pono (autonomy): it waits for their « yes », or Pono builds it in an autonomous work window. The setting « review only » prepares nothing.",
  ].join('\n');

export interface RoutineProject {
  name: string;
  slug: string;
  level: 'signal' | 'propose' | 'build' | 'test';
  /** The spec already waiting, queued or being built, if any, or enough of them to review. */
  active: string | null;
  /** The specs still to review: only an independent one may be prepared meanwhile (spec 038). */
  reading?: string[];
  /** The plan could not be read now. */
  unread: boolean;
  next: { id: string; name: string; phase: string } | null;
}

function situation(p: RoutineProject): string {
  if (p.level === 'signal') return "nothing to do: the person's setting is « review only ».";
  if (p.active) return `nothing to do: spec ${p.active} comes first.`;
  if (p.unread) return 'nothing to do now: the plan could not be read.';
  if (!p.next) return 'nothing to do: no spec of the plan is ready.';
  const entry = `PREPARE plan entry ${p.next.id} « ${p.next.name} » (phase « ${p.next.phase} »)`;
  return p.reading?.length
    ? `${entry}, ONLY IF INDEPENDENT of what is still to review: ${p.reading.join(', ')}.`
    : `${entry}.`;
}

/** What one run may do, project by project (C1, C4). */
export function routineRun(projects: RoutineProject[]): string {
  if (!projects.length) return 'No project: nothing to do.';
  const todo = projects.some((p) => situation(p).startsWith('PREPARE'));
  return [
    ...projects.map((p) => `${p.name} (${p.slug}): ${situation(p)}`),
    ...(todo
      ? [
          '',
          'For each project to PREPARE: read its files (project_files), then write one spec for that plan entry only, in the language of the brief: a short title, acceptance criteria and tasks that follow its method, with facts found in those files and never a placeholder. It can be finished without asking the person anything midway: one that needs an approval or a fact only they have stops at that point, and says so in its title and criteria. Send it with propose_spec and routine: true. If a fact only the person has is missing, do not propose: tell them which one.',
          ...(projects.some((p) => p.reading?.length && situation(p).startsWith('PREPARE'))
            ? [
                'Where it says « only if independent »: read those specs (list_specs) first. When the entry needs nothing they bring and changes other pages and other data, send it with independent: true. When you are not sure, prepare nothing for that project and say which spec comes first.',
              ]
            : []),
          'Never call decide, request_change, queue, autonomy, test_release, production or signals during a routine.',
        ]
      : []),
  ].join('\n');
}
