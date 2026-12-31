import { PROJECT_LEVELS, type MethodFile } from '@pono/contracts';
import {
  findMethod,
  FRAMING_STEPS,
  LEVEL_QUESTION,
  levelOf,
  readMethod,
  type KnownMethod,
} from '@pono/methods';
import { addPhases, PLAN_FILES, type PlanFiles } from '@pono/plan';
import { AppError } from '@pono/platform';
import {
  briefText,
  mergeBrief,
  NewProject,
  planText,
  writeFrame,
  type Project,
  type ProjectFrame,
  type ProjectsDeps,
} from '@pono/projects';

/** What the assistant is told when a project has no plan: an advice, never a refusal (spec 061). */
export const UNFRAMED =
  'This project has no plan yet. Say it once, in one sentence, and offer to frame it: what version 1 is for (trial, launch or full product), then the phases (frame_project, then plan_project). If the person wants to go on with this change, go on.';

/** True when the plan was read and lists no phase; an unreadable plan is another matter. */
export const hasNoPhase = (files: PlanFiles | null): boolean =>
  files !== null && (files.texts.plan === null || files.plan?.plan?.phases.length === 0);

export function methodsText(methods: readonly KnownMethod[]): string {
  return [
    'Methods (pick the one that fits the idea, then call frame_project with its id):',
    ...methods.map(
      (m) =>
        `- ${m.method.id}: ${m.method.label}${m.mine ? " (the person's own)" : ''}. ${m.method.when}`,
    ),
    'Better for a new idea: call frame_project with idea (the person’s own sentence); Pono gives the three questions, the goal, what must not get worse and the first criteria.',
    'The person may also write their own method: save_method.',
  ].join('\n');
}

const phaseLine = (p: MethodFile['phases'][number], i: number) =>
  `  ${i + 1}. ${p.title}: ${p.exit ?? ''} Specs: ${p.specs.join('; ')}.`;

function levelsText(method: MethodFile): string[] {
  return PROJECT_LEVELS.flatMap((id) => {
    const level = levelOf(method, id);
    return [
      `- ${id}${id === 'launch' ? ' (advised by default)' : ''}: ${level.for ?? 'the phases below.'}${level.leavesOut ? ` Left out: ${level.leavesOut}` : ''}`,
      ...level.phases.map(phaseLine),
    ];
  });
}

/** A method as the assistant uses it: the level first, then the questions, then the phases. */
export function methodText(known: KnownMethod, ownDatabases: readonly string[]): string {
  const { method } = known;
  const { spec } = method;
  return [
    `${method.label} (${method.id})${known.mine ? ", the person's own method" : ''}. ${method.when}`,
    '',
    ...LEVEL_QUESTION,
    '',
    'The three levels, each with its phases (adjust them with the person):',
    ...levelsText(method),
    '',
    'Questions (only those the idea leaves open):',
    ...method.questions.map((q, i) => `${i + 1}. ${q}`),
    ...(method.requirements.length
      ? ['', 'Requirements the agent will follow:', ...method.requirements.map((r) => `- ${r}`)]
      : []),
    ...(spec
      ? [
          '',
          'How each spec is written (show it with propose_spec before any code):',
          ...(spec.criteria
            ? [`- criteria: ${spec.criteria.min ?? 0} to ${spec.criteria.max ?? 20}`]
            : []),
          ...(spec.tasks ? [`- tasks: ${spec.tasks.min ?? 0} to ${spec.tasks.max ?? 20}`] : []),
          ...spec.rules.map((r) => `- ${r}`),
        ]
      : []),
    ...ownDatabases,
    '',
    ...FRAMING_STEPS,
  ].join('\n');
}

/** The method asked, or the one the project already follows. */
async function methodFor(
  deps: ProjectsDeps,
  accountId: string,
  asked: string | undefined,
  written: string | null,
): Promise<ProjectFrame['method'] & { file: MethodFile }> {
  const kept = written ? readMethod(written).method : null;
  if (kept && (!asked || asked === kept.id))
    return { id: kept.id, label: kept.label, text: written!, file: kept };
  const known = await findMethod(deps.db, accountId, asked ?? 'other');
  if (!known) throw new AppError('method_not_found', 404);
  const { method: file, text } = known;
  return { id: file.id, label: file.label, text, file };
}

/** Frames a project that exists, or takes it further (spec 061): adds, never rewrites the plan. */
export async function planProject(
  deps: ProjectsDeps,
  person: { id: string; login: string },
  project: Project,
  files: PlanFiles | null,
  args: Record<string, unknown>,
): Promise<string> {
  const asked = NewProject.pick({ method: true, level: true, brief: true, phases: true })
    .required({ level: true })
    .safeParse(args);
  if (!asked.success) throw new AppError('invalid_project', 400);
  // Read on staging, written on staging: a plan Pono cannot read now is never written over.
  if (!files || files.ref !== 'staging') throw new AppError('plan_unreadable', 503);
  const { level, brief = {}, phases } = asked.data;
  const { file, ...method } = await methodFor(
    deps,
    person.id,
    asked.data.method,
    files.texts.method,
  );
  const plan = levelOf(file, level);
  const frame: ProjectFrame = {
    level: { id: level, for: plan.for, leavesOut: plan.leavesOut },
    method,
    brief,
    phases: (phases ?? plan.phases).map((p) => ({
      title: p.title,
      ...(p.exit ? { exit: p.exit } : {}),
      specs: [...p.specs],
    })),
  };
  const next = addPhases(files.texts.plan ?? planText(project.name, []), frame.phases);
  if (!next) throw new AppError('plan_unreadable', 409);
  const texts = {
    [PLAN_FILES.brief]: files.texts.brief
      ? mergeBrief(files.texts.brief, frame)
      : briefText(project.idea || '—', frame),
    [PLAN_FILES.plan]: next.text,
    [PLAN_FILES.method]: method.text,
  };
  const before: Record<string, string | null> = {
    [PLAN_FILES.brief]: files.texts.brief,
    [PLAN_FILES.plan]: files.texts.plan,
    [PLAN_FILES.method]: files.texts.method,
  };
  const changed = Object.entries(texts)
    .filter(([path, content]) => before[path] !== content)
    .map(([path, content]) => ({ path, content }));
  await writeFrame(deps, person, project.slug, frame, changed);
  return [
    changed.length
      ? `« ${project.name} » is framed: ${changed.map((f) => f.path).join(', ')} written on staging.`
      : `« ${project.name} » already had all of it: nothing was written.`,
    `Level: ${level}. Method: ${method.label}.`,
    next.added.length ? `Phases added: ${next.added.join('; ')}.` : 'No phase was missing.',
    'Next: show the first spec still to do with propose_spec (project_files gives the plan). When an open spec changed the plan too, the agent brings both together.',
  ].join('\n');
}
