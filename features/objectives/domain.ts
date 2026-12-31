import {
  understand,
  type Answer,
  type MockupStyle,
  type ObjectiveSheet,
  type ProjectObjective,
  type Understood,
} from '@pono/contracts';

type Lang = 'fr' | 'en';

/** What the person agreed, read again with its sheet. */
export function readObjective(
  sheets: readonly ObjectiveSheet[],
  objective: ProjectObjective,
  lang: Lang,
): (Understood & { sheet: ObjectiveSheet }) | null {
  const sheet = sheets.find((s) => s.id === objective.sheet);
  if (!sheet) return null;
  const answers = sheet.questions.map((q): Answer | undefined => {
    const said = objective.answers.find((a) => [q.ask.fr, q.ask.en].includes(a.question));
    if (!said) return undefined;
    const option = q.options.findIndex((o) => [o.label.fr, o.label.en].includes(said.answer));
    return option < 0 ? { text: said.answer } : { option };
  });
  const read = understand(sheet, answers, lang, objective.goal ?? undefined);
  const kept = objective.guards;
  return {
    sheet,
    ...read,
    guards: kept ? sheet.guards.filter((g) => kept.includes(g.id)) : read.guards,
  };
}

const quoted = (text: string) => JSON.stringify(text);

/** `.pono/objective.yaml`: what the agent builds for, in the person's language. */
export function objectiveText(
  sheets: readonly ObjectiveSheet[],
  objective: ProjectObjective,
  lang: Lang,
): string {
  const read = readObjective(sheets, objective, lang);
  if (!read) return '';
  const { goal, guards, counts, tools, sheet } = read;
  const own = objective.wish && !objective.goal;
  return [
    '# What the application is for, agreed with the person. Read by Pono and by the agent.',
    '# The agent never changes this file: the person does, in Pono.',
    'version: 1',
    `sheet: ${sheet.id}`,
    'goal:',
    ...(own
      ? [`  wish: ${quoted(objective.wish)}`]
      : [
          `  measure: ${goal.measure}`,
          `  name: ${quoted(goal.name[lang])}`,
          `  better: ${goal.better}`,
          `  target: ${String(objective.target ?? goal.target)}${goal.unit === 'share' ? ' # percent' : ''}`,
          `  days: ${String(goal.days)}`,
        ]),
    'must_not_get_worse:',
    ...guards.map((g) => `  - ${quoted(g.says[lang])} # ${g.measure}`),
    'the_application_counts:',
    ...counts.flatMap((c) => [
      `  - key: ${c.key}`,
      `    name: { fr: ${quoted(c.name.fr)}, en: ${quoted(c.name.en)} }`,
      `    unit: ${c.unit}`,
      `    better: ${c.better}`,
      `    how: ${quoted(c.how[lang])}`,
    ]),
    'criteria:',
    ...objective.criteria.map(
      (c) => `  - { by: ${c.mine ? 'person' : 'pono'}, text: ${quoted(c.text)} }`,
    ),
    ...(tools.length || objective.tools.length ? ['tools:'] : []),
    ...tools.map((t) => `  - { for: ${quoted(t.for[lang])}, when: ${quoted(t.when[lang])} }`),
    ...objective.tools.map(
      (t) => `  - { for: ${quoted(t.for)}, the_person_prefers: ${quoted(t.use)} }`,
    ),
    'may_change:',
    ...sheet.levers.map((l) => `  - ${quoted(l[lang])}`),
    '',
  ].join('\n');
}

export const MOCKUP_NAME = { fr: 'Maquette à toucher', en: 'Mockup to touch' } as const;

export interface Style extends MockupStyle {
  /** How many photos or logos wait in the project's library. */
  photos: number;
}

/** The first spec: something to touch before any real code (spec 072, C8). */
export function mockupRequest(
  sheets: readonly ObjectiveSheet[],
  project: { name: string; idea: string; objective: ProjectObjective },
  style: Style,
  lang: Lang,
): { title: string; request: string; criteria: string[] } {
  const read = readObjective(sheets, project.objective, lang);
  const { objective } = project;
  const fr = lang === 'fr';
  const given = [
    ...(style.photos
      ? [
          fr
            ? `- Images déposées par la personne\u00a0: ${String(style.photos)}, dans la bibliothèque du projet. Un logo s’y trouve peut-être\u00a0: sers-t’en tel quel.`
            : `- Images the person gave: ${String(style.photos)}, in the project’s library. A logo may be among them: use it as it is.`,
        ]
      : []),
    ...(style.colour
      ? [`- ${fr ? 'Couleur choisie\u00a0' : 'Colour chosen'}: ${style.colour}`]
      : []),
    ...(style.site
      ? [
          `- ${fr ? 'Site aimé, pour l’esprit et jamais pour le copier\u00a0' : 'Site they like, for its spirit and never to copy it'}: ${style.site}`,
        ]
      : []),
    ...(style.words ? [`- ${fr ? 'Ses mots\u00a0' : 'Their words'}: ${style.words}`] : []),
  ];
  const mine = objective.criteria.filter((c) => c.mine).map((c) => c.text);
  if (fr)
    return {
      title: MOCKUP_NAME.fr,
      request: [
        `Fais une maquette cliquable de «\u00a0${project.name}\u00a0», pour que la personne la touche avant tout vrai code.`,
        `Ce qu’elle veut\u00a0: ${project.idea || (read?.sheet.build.fr ?? '')}`,
        ...objective.answers.map((a) => `- ${a.question} ${a.answer}`),
        'Construis les vrais écrans de l’application, à leur vraie adresse, avec le vrai système de design (couleurs, textes, espaces, composants dans src/design)\u00a0: ils seront gardés. Le geste principal se fait du début à la fin, avec des données d’exemple marquées comme telles et gardées dans la page seulement.',
        'Pas de base de données, pas de compte, pas d’e-mail, pas de paiement\u00a0: rien de cela dans cette spec.',
        given.length
          ? `Ce qu’elle a donné pour le style\u00a0:\n${given.join('\n')}`
          : 'Elle n’a rien donné pour le style\u00a0: écris le nom simplement et choisis une direction qui va avec le sujet, marquée provisoire.',
        'Écris dans DECISIONS.md ce qui reste provisoire\u00a0: logo, photos, textes, informations légales.',
      ].join('\n'),
      criteria: [
        'Le geste principal se fait du début à la fin dans la maquette, sur téléphone et sur ordinateur',
        'Les données d’exemple sont marquées comme telles, et rien n’est envoyé ni gardé',
        ...(given.length ? ['Ce que la personne a donné pour le style est utilisé'] : []),
        'Couleurs, textes et composants sont dans le système de design, pas dans les écrans',
        'Aucun avis, chiffre ou promesse inventés',
        ...mine,
      ].slice(0, 12),
    };
  return {
    title: MOCKUP_NAME.en,
    request: [
      `Make a clickable mockup of “${project.name}”, for the person to touch before any real code.`,
      `What they want: ${project.idea || (read?.sheet.build.en ?? '')}`,
      ...objective.answers.map((a) => `- ${a.question} ${a.answer}`),
      'Build the real screens of the application, at their real addresses, with the real design system (colours, type, spacing, components in src/design): they will be kept. The main gesture works from start to end, with sample data marked as such and kept in the page only.',
      'No database, no account, no e-mail, no payment: none of it in this spec.',
      given.length
        ? `What they gave for the style:\n${given.join('\n')}`
        : 'They gave nothing for the style: write the name simply and choose a direction that suits the subject, marked provisional.',
      'Write in DECISIONS.md what stays provisional: logo, photos, texts, legal information.',
    ].join('\n'),
    criteria: [
      'The main gesture works from start to end in the mockup, on a phone and on a computer',
      'Sample data is marked as such, and nothing is sent or kept',
      ...(given.length ? ['What the person gave for the style is used'] : []),
      'Colours, type and components live in the design system, not in the screens',
      'No invented review, figure or promise',
      ...mine,
    ].slice(0, 12),
  };
}
