/** What waits for the person's word (spec 027). */
export type WaitingKind =
  | 'validate'
  | 'review'
  | 'stuck'
  | 'limit'
  | 'secret'
  | 'release'
  | 'signal'
  | 'loop'
  | 'instruction'
  | 'goal'
  | 'ask'
  | 'ring';

export interface Waiting {
  kind: WaitingKind;
  project: { slug: string; name: string };
  /** The spec (number and title) or the secret's name. */
  subject: string;
  /** For a review: the verifier's count, when it has judged. */
  verdict: { pass: number; fail: number; total: number } | null;
  since: Date;
  /** For an agent at its usage limit: when it can be started again, if known (spec 027b). */
  resumesAt: Date | null;
  /** A proposal Pono could not start by itself: why (spec 035). */
  held: 'no_window' | 'budget' | null;
  /** A spec that repairs what is broken online (spec 028). */
  repairs?: boolean;
  /** The contributor who proposed the spec (spec 039); null once their account is gone. */
  from?: string | null;
  /** Where the person decides, from the console's root. */
  path: string;
  /** One e-mail per wait: which spec at which gate, or which secret. */
  key: string;
}

/** The key of a spec waiting at a gate; a new gate (or a new delivery) is a new wait. */
export const specKey = (specId: string, kind: WaitingKind, at: Date) =>
  `spec:${specId}:${kind}:${at.getTime()}`;
export const secretKey = (requestId: string) => `secret:${requestId}`;
export const releaseKey = (releaseId: string) => `release:${releaseId}`;
/** A fault that comes back is a new wait. */
export const signalKey = (signalId: string, since: Date) => `signal:${signalId}:${since.getTime()}`;

/** A loop that speaks again is a new wait. */
export const loopKey = (loopId: string, since: Date) => `loop:${loopId}:${since.getTime()}`;

/** What a sentence of the person told (spec 073); told again, it is a new wait. */
export const instructionKey = (id: string, since: Date) => `instruction:${id}:${since.getTime()}`;

/** Each end, or each failure, of a goal is a new wait. */
export const goalKey = (goalId: string, since: Date) => `goal:${goalId}:${since.getTime()}`;

/** What rang and only tells (spec 049); the same thing again is a new wait. */
export const ringKey = (arrivalId: string, since: Date) => `ring:${arrivalId}:${since.getTime()}`;

/** One request of an agent at a server (spec 048). */
export const askKey = (askId: string) => `ask:${askId}`;

const WHAT = {
  fr: {
    validate: 'une spec à valider',
    review: 'une spec à relire',
    stuck: 'une spec arrêtée',
    limit: 'agent à sa limite',
    secret: 'un secret demandé',
    release: 'publication en échec',
    signal: 'un problème en ligne',
    loop: 'un chiffre à regarder',
    instruction: 'des nouvelles d’une consigne',
    goal: 'des nouvelles d’un but',
    ask: 'ton agent demande un accord',
    ring: 'un outil te prévient',
  },
  en: {
    validate: 'a spec to validate',
    review: 'a spec to review',
    stuck: 'a stopped spec',
    limit: 'agent at its limit',
    secret: 'a secret asked',
    release: 'release failed',
    signal: 'a problem online',
    loop: 'a figure to look at',
    instruction: 'news of an instruction',
    goal: 'news of a goal',
    ask: 'your agent asks for a yes',
    ring: 'a tool tells you something',
  },
} as const;

const LEAD = {
  fr: {
    validate: 'Pono propose la spec suivante. Elle attend ton « oui » pour partir.',
    review: 'Ton agent a livré. La PR attend ta relecture.',
    stuck: 'Ton agent s’est arrêté sans livrer. Dis-lui quoi changer, ou abandonne la spec.',
    limit: 'Ton agent a atteint sa limite d’usage avant de livrer. Relance-le avec « changer ».',
    secret: 'Ton agent a besoin d’un secret de ton application. Tu le donnes dans la console.',
    release: 'La publication ne s’est pas terminée. Tu peux demander la correction ou réessayer.',
    loop: 'Un chiffre a fait parler une de tes boucles. Regarde-le, puis dis à Pono que tu l’as vu.',
    instruction:
      'Pono suit une de tes consignes et a du nouveau. Lis-le, puis dis-lui que tu l’as vu.',
    goal: 'Ton but est terminé, ou ne peut plus avancer sans toi. Regarde le bilan de ses essais.',
    ask: 'Ton agent veut changer quelque chose dans un de tes outils. Rien n’est fait sans ton « oui ».',
    ring: 'Quelque chose est arrivé de l’extérieur. Regarde-le, puis fais-en une carte ou range-le.',
    signal: 'Ton application en ligne a un problème. Tu peux demander la correction ou l’ignorer.',
  },
  en: {
    validate: 'Pono proposes the next spec. It waits for your « yes » to start.',
    review: 'Your agent delivered. The pull request waits for your review.',
    stuck: 'Your agent stopped without delivering. Tell it what to change, or abandon the spec.',
    limit: 'Your agent reached its usage limit before delivering. Start it again with « change ».',
    secret: 'Your agent needs a secret of your application. You give it in the console.',
    release: 'The release did not finish. You can ask for the repair or try again.',
    loop: 'A figure set off one of your loops. Look at it, then tell Pono you have seen it.',
    instruction:
      'Pono follows one of your instructions and has news. Read it, then say you have seen it.',
    goal: 'Your goal ended, or cannot go on without you. Look at what its tries gave.',
    ask: 'Your agent wants to change something in one of your tools. Nothing is done without your « yes ».',
    ring: 'Something came from outside. Look at it, then make a card of it or put it away.',
    signal: 'Your application online has a problem. You can ask for the repair or ignore it.',
  },
} as const;

export const VERDICT = {
  fr: (v: { pass: number; total: number }) =>
    `Vérificateur : ${v.pass} critère(s) sur ${v.total} réussi(s).`,
  en: (v: { pass: number; total: number }) => `Verifier: ${v.pass} of ${v.total} criteria passed.`,
};
const HELD = {
  fr: {
    no_window: 'Aucune plage de travail autonome n’est réglée : Pono ne l’a pas lancée.',
    budget: 'Le budget de travail autonome de la semaine est utilisé : Pono ne l’a pas lancée.',
  },
  en: {
    no_window: 'No autonomous work window is set: Pono did not start it.',
    budget: 'This week’s autonomous work budget is used up: Pono did not start it.',
  },
} as const;
const FROM = {
  fr: (login: string | null) =>
    `${login ?? 'Un ancien membre du projet'} propose cette spec. Rien ne part sans ton « oui ».`,
  en: (login: string | null) =>
    `${login ?? 'A former member of the project'} proposes this spec. Nothing starts without your « yes ».`,
};
const RESUMES = {
  fr: (at: string) => `Possible à partir du ${at} UTC.`,
  en: (at: string) => `Possible from ${at} UTC.`,
};
const utc = (at: Date, lang: 'fr' | 'en') =>
  new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(at);
const OPEN = { fr: 'Ouvrir dans Pono', en: 'Open in Pono' };
const WHY = {
  fr: 'Tu reçois cet e-mail parce que les e-mails « À décider » sont activés sur ton accueil Pono.',
  en: 'You receive this e-mail because « À décider » e-mails are on in your Pono home.',
};

export const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

type Both<T> = { fr: T; en: T };

/** The one format of Pono's e-mails: French then English, a title line, one link, why it came. */
export function letter({
  subject,
  link,
  why,
  ...lines
}: Both<string[]> & { subject: string; link: string; why: Both<string> }): {
  subject: string;
  text: string;
  html: string;
} {
  const text = [
    ...lines.fr,
    `${OPEN.fr} : ${link}`,
    '',
    '—',
    '',
    ...lines.en,
    `${OPEN.en}: ${link}`,
    '',
    why.fr,
    why.en,
  ].join('\n');
  const block = (lang: 'fr' | 'en') =>
    `<div lang="${lang}">${lines[lang]
      .map((line, i) =>
        i === 0 ? `<p><strong>${escape(line)}</strong></p>` : `<p>${escape(line)}</p>`,
      )
      .join('')}<p><a href="${escape(link)}">${OPEN[lang]}</a></p></div>`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1c1b19">${block('fr')}<hr style="border:0;border-top:1px solid #ddd">${block('en')}<p style="color:#6b6863;font-size:13px">${escape(why.fr)}<br>${escape(why.en)}</p></body></html>`;
  return { subject, text, html };
}

/** What a wait says by e-mail. */
export function mailOf(
  item: Waiting,
  publicUrl: string,
): { subject: string; text: string; html: string } {
  const link = `${publicUrl.replace(/\/$/, '')}${item.path}`;
  const subject = `À décider · ${item.project.name} · ${WHAT.fr[item.kind]} / ${WHAT.en[item.kind]}`;
  const part = (lang: 'fr' | 'en') =>
    [
      `${item.project.name} — ${item.subject}`,
      item.from === undefined ? LEAD[lang][item.kind] : FROM[lang](item.from),
      ...(item.held ? [HELD[lang][item.held]] : []),
      ...(item.resumesAt ? [RESUMES[lang](utc(item.resumesAt, lang))] : []),
      ...(item.verdict ? [VERDICT[lang](item.verdict)] : []),
    ].filter(Boolean);
  return letter({ subject, link, why: WHY, fr: part('fr'), en: part('en') });
}
