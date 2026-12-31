import { startIn } from '@pono/autonomy';
import type { SummarySettings } from '@pono/contracts';
import { escape, VERDICT, type Waiting, type WaitingKind } from './domain.ts';

/** One line of a summary: what waits for the person, or what moved without her. */
export interface SummaryLine {
  kind: WaitingKind | 'staging' | 'planned' | 'working';
  project: { slug: string; name: string };
  subject: string;
  verdict: Waiting['verdict'];
  /** For a planned start: when. */
  at: Date | null;
  path: string;
  /** It happened since the summary before. */
  fresh: boolean;
}

/** A capture of a spec to review; `id` names it inside the e-mail. */
export interface SummaryImage {
  id: string;
  subject: string;
  mime: string;
  bytes: Buffer;
}

export interface Summary {
  since: Date;
  minutes: number;
  lines: SummaryLine[];
  images: SummaryImage[];
}

/** At most this many captures in one summary. */
export const MAX_IMAGES = 5;

/** The next chosen moment strictly after `after`: always a full hour of the person's time zone. */
export function nextMoment({ days, hour, timeZone }: SummarySettings, after: Date): Date {
  const windows = [{ days, from: hour, to: (hour + 1) % 24 }];
  const found = startIn({ windows, timeZone }, after)!;
  // Already inside the chosen hour: the one after. Three hours on, past an hour the clocks repeat.
  return +found > +after
    ? found
    : startIn({ windows, timeZone }, new Date(+after + 3 * 3_600_000))!;
}

/** Nothing new: no e-mail goes. */
export const hasNews = (summary: Summary) =>
  summary.minutes > 0 || summary.lines.some((l) => l.fresh);

const KIND = {
  fr: {
    review: 'à relire',
    validate: 'proposée, attend ton « oui »',
    stuck: 'arrêtée sans livrer',
    limit: 'arrêtée par la limite d’usage de ton agent',
    secret: 'secret demandé',
    release: 'publication en échec',
    signal: 'problème en ligne',
    loop: 'une boucle a parlé',
    instruction: 'du nouveau pour une consigne',
    goal: 'des nouvelles d’un but',
    ask: 'ton agent demande un accord',
    ring: 'un outil te prévient',
    staging: 'arrivée sur staging',
    planned: 'prévue',
    working: 'en cours',
  },
  en: {
    review: 'to review',
    validate: 'proposed, waits for your « yes »',
    stuck: 'stopped without delivering',
    limit: 'stopped by your agent’s usage limit',
    secret: 'secret asked',
    release: 'release failed',
    signal: 'problem online',
    loop: 'a loop spoke',
    instruction: 'news for an instruction',
    goal: 'news of a goal',
    ask: 'your agent asks for a yes',
    ring: 'a tool tells you something',
    staging: 'now on staging',
    planned: 'planned',
    working: 'in progress',
  },
} as const;
const HEAD = {
  fr: { waits: 'Ce qui t’attend', moved: 'Ce qui a avancé' },
  en: { waits: 'What waits for you', moved: 'What moved' },
};
const MINUTES = {
  fr: (n: number) => `${n} minutes de travail de tes agents depuis le résumé précédent.`,
  en: (n: number) => `${n} minutes of work by your agents since the summary before.`,
};
const NONE = { fr: 'Rien ne t’attend.', en: 'Nothing waits for you.' };
const OPEN = { fr: 'Ouvrir Pono', en: 'Open Pono' };
const WHY = {
  fr: 'Tu reçois ce résumé au moment que tu as choisi. Tu peux le changer ou l’arrêter sur ton accueil Pono.',
  en: 'You receive this summary at the moment you chose. Change it or stop it in your Pono home.',
};

export const isMove = (line: SummaryLine) =>
  line.kind === 'staging' || line.kind === 'planned' || line.kind === 'working';

/** The summary's e-mail: French then English, a link per line, the captures inside. */
export function summaryMail(
  summary: Summary,
  publicUrl: string,
  timeZone: string,
): { subject: string; text: string; html: string } {
  const root = publicUrl.replace(/\/$/, '');
  const waits = summary.lines.filter((l) => !isMove(l));
  const moved = summary.lines.filter(isMove);
  const when = (at: Date, lang: 'fr' | 'en') =>
    new Intl.DateTimeFormat(lang, {
      weekday: 'long',
      hour: 'numeric',
      minute: '2-digit',
      timeZone,
    }).format(at);
  const say = (l: SummaryLine, lang: 'fr' | 'en') =>
    [
      `${l.project.name} · ${l.subject} : ${KIND[lang][l.kind]}${l.at ? ` (${when(l.at, lang)})` : ''}.`,
      ...(l.verdict ? [VERDICT[lang](l.verdict)] : []),
    ].join(' ');
  const text = (lang: 'fr' | 'en') => [
    HEAD[lang].waits,
    ...(waits.length ? waits.map((l) => `- ${say(l, lang)} ${root}${l.path}`) : [NONE[lang]]),
    ...(moved.length
      ? ['', HEAD[lang].moved, ...moved.map((l) => `- ${say(l, lang)} ${root}${l.path}`)]
      : []),
    '',
    MINUTES[lang](summary.minutes),
  ];
  const list = (lines: SummaryLine[], lang: 'fr' | 'en') =>
    `<ul style="padding-left:18px">${lines
      .map((l) => `<li><a href="${escape(`${root}${l.path}`)}">${escape(say(l, lang))}</a></li>`)
      .join('')}</ul>`;
  const block = (lang: 'fr' | 'en') =>
    `<div lang="${lang}"><p><strong>${HEAD[lang].waits}</strong></p>${
      waits.length ? list(waits, lang) : `<p>${NONE[lang]}</p>`
    }${moved.length ? `<p><strong>${HEAD[lang].moved}</strong></p>${list(moved, lang)}` : ''}<p>${MINUTES[lang](summary.minutes)}</p></div>`;
  const pictures = summary.images
    .map(
      (i) =>
        `<p>${escape(i.subject)}<br><img src="cid:${i.id}" alt="${escape(i.subject)}" style="max-width:100%;border:1px solid #ddd"></p>`,
    )
    .join('');
  return {
    subject: `Résumé Pono · ${waits.length} à décider / Pono summary · ${waits.length} to decide`,
    text: [
      ...text('fr'),
      '',
      '—',
      '',
      ...text('en'),
      '',
      `${OPEN.fr} / ${OPEN.en}: ${root}/`,
      '',
      WHY.fr,
      WHY.en,
    ].join('\n'),
    html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1c1b19">${block('fr')}${pictures}<hr style="border:0;border-top:1px solid #ddd">${block('en')}<p><a href="${escape(root)}/">${OPEN.fr} / ${OPEN.en}</a></p><p style="color:#6b6863;font-size:13px">${escape(WHY.fr)}<br>${escape(WHY.en)}</p></body></html>`,
  };
}

const SAY = {
  review: 'ready to review',
  validate: "proposed, waits for the person's « yes »",
  stuck: 'stopped without delivering: the person says what to change, or abandons',
  limit: "stopped by the agent's usage limit",
  secret: 'the agent asked this secret: the person gives it in the console',
  release: 'a release failed',
  signal: 'a problem online (signals)',
  loop: 'a figure set off a loop the person wrote (loops)',
  instruction: 'news for an instruction the person wrote (instructions)',
  goal: 'a goal ended, or cannot go on (goals)',
  ask: 'the agent asks to change something in a connected tool (project_servers, then answer_request)',
  ring: 'something came from outside (wake_ups)',
  staging: 'moved to staging',
  planned: 'Pono starts it by itself',
  working: 'in progress',
};
/** The same summary for the assistant, who says it in the person's language. */
export function summaryWords(summary: Summary): string {
  const say = (l: SummaryLine) =>
    `- ${l.project.name}, ${l.subject}: ${SAY[l.kind]}${l.at ? ` at ${l.at.toISOString()}` : ''}${l.verdict ? ` (verifier: ${l.verdict.pass} of ${l.verdict.total} criteria passed)` : ''}${l.fresh ? ' [new]' : ''}`;
  const waits = summary.lines.filter((l) => !isMove(l));
  const moved = summary.lines.filter(isMove);
  return [
    `Since ${summary.since.toISOString()}: ${summary.minutes} minutes of work.`,
    waits.length ? 'Waits for the person:' : 'Nothing waits for the person.',
    ...waits.map(say),
    ...(moved.length ? ['Moved or planned:', ...moved.map(say)] : []),
  ].join('\n');
}
