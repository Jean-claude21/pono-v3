import { langOf, sheetFor, understand, type ObjectiveSheet } from '@pono/contracts';
import { mockupRequest, objectiveSheets } from '@pono/objectives';
import type { Project } from '@pono/projects';

const list = (lines: readonly string[]) => lines.map((l) => `- ${l}`);

function sheetText(sheet: ObjectiveSheet, sure: boolean, lang: 'fr' | 'en'): string {
  const read = understand(sheet, [], lang);
  return [
    sure
      ? `This idea points to « ${sheet.label[lang]} » (sheet: ${sheet.id}): ${sheet.build[lang]}.`
      : `No sheet recognises this idea: say so, and take the closest with the person, or « ${sheet.label[lang]} » (sheet: ${sheet.id}).`,
    `Other sheets: ${objectiveSheets()
      .filter((s) => s.id !== sheet.id)
      .map((s) => `${s.id} (${s.label[lang]})`)
      .join(', ')}.`,
    '',
    'Ask these questions one at a time, never more, never a technical one. The first answer is the one advised; the person may answer in their own words or say « choose for me »:',
    ...sheet.questions.flatMap((q, i) => [
      `${i + 1}. ${q.ask[lang]} (${q.why[lang]})`,
      ...q.options.map((o) => `   - ${o.label[lang]}${o.goal ? ` [goal: ${o.goal}]` : ''}`),
    ]),
    '',
    'Then show one summary to correct, before creating anything:',
    '- The goal to improve, one at a time:',
    ...sheet.goals.map(
      (g) =>
        `   - ${g.id}: ${g.name[lang]}, first target ${String(g.target)} over ${String(g.days)} days`,
    ),
    '- What must not get worse:',
    ...sheet.guards.map((g) => `   - ${g.id}: ${g.says[lang]}`),
    '- With which tools (the application counts by itself, nothing to link; the person may prefer another tool):',
    ...sheet.tools.map((t) => `   - ${t.for[lang]}: ${t.when[lang]}`),
    '- When it is done:',
    ...read.criteria.map((c) => `   - ${c}`),
    '',
    `Once they agree, call start_project with name, idea, level and objective: { lang: "${lang}", sheet, goal (null and wish when they want something else), target, answers: [{ question, answer }], criteria: [{ text, mine }], guards, tools: [{ for, use }] }. Keep every criterion of the person word for word, with mine: true.`,
  ].join('\n');
}

/** The conversation of a new project, for any assistant (spec 072). */
export function ideaText(idea: string): string {
  const found = sheetFor(objectiveSheets(), idea)!;
  return sheetText(found.sheet, found.sure, langOf(idea) === 'en' ? 'en' : 'fr');
}

/** What comes right after the project exists: the style, then a mockup to touch. */
export function mockupText(project: Pick<Project, 'name' | 'idea' | 'slug' | 'frame'>): string[] {
  const objective = project.frame?.objective;
  if (!objective) return [];
  const { title, request, criteria } = mockupRequest(
    objectiveSheets(),
    { name: project.name, idea: project.idea, objective },
    { photos: 0 },
    objective.lang,
  );
  return [
    'Next, before any real code: ask once for a logo, a colour, photos or a site they like. All of it is optional; what is missing stays provisional.',
    'Then launch this first spec, with what they gave added to the request:',
    `Title: ${title}`,
    `Request:\n${request}`,
    'Criteria:',
    ...list(criteria),
  ];
}
