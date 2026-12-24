import type { HandoverResponse } from '@pono/contracts';

export const STAGES = ['production', 'staging'] as const;
export type Stage = (typeof STAGES)[number];
export type Language = 'fr' | 'en';

export const LINK_MINUTES = 10;

export const copyName = (slug: string, stage: Stage, at: Date) =>
  `${slug}-${stage}-${at.toISOString().slice(0, 10)}.sql`;
export const sheetName = (slug: string, language: Language) =>
  `${slug}-${language === 'fr' ? 'passation' : 'handover'}.md`;

export interface SheetFacts extends HandoverResponse {
  name: string;
  idea: string;
  day: string;
  /** The project began with Pono's application: its commands are known. */
  starter: boolean;
  /** The variables Pono wrote at the host by itself. */
  variables: readonly string[];
}

/** What Pono puts in the application to hear its errors: of no use without Pono. */
const forPono = (name: string) => name.startsWith('PONO_');

const WORDS = {
  fr: {
    title: (name: string) => `# ${name} : fiche de passation`,
    made: (day: string) => `Écrite le ${day}. Aucune valeur secrète n'est dans cette fiche.`,
    where: '## Où est chaque chose',
    head: '| Chose | Où | À qui |\n| --- | --- | --- |',
    code: 'Code',
    you: 'propriétaire du projet',
    pono: 'compte de Pono, à reprendre avant de partir',
    account: (label: string) => `compte « ${label} »`,
    database: { production: 'Base de production', staging: 'Base de staging' },
    atPono: 'chez Pono',
    site: { production: 'Version en ligne', staging: 'Version de test' },
    domain: 'Domaine',
    domainOn: 'en service, géré chez celui qui vend le domaine',
    domainOff: 'pas encore en service',
    keys: '## Les clés de l’application',
    keysNote:
      'Seulement leurs noms. Les valeurs de production sont dans les variables du site, chez l’hébergeur.',
    keysHead: '| Nom | Sert à |\n| --- | --- |',
    use: {
      DATABASE_URL: 'l’adresse de la base',
      APP_URL: 'l’adresse publique du site',
      APP_STAGE: 'dire si c’est la version de test ou celle en ligne',
    } as Record<string, string>,
    given: 'clé donnée au projet',
    signals: 'signale les erreurs à Pono ; à retirer une fois parti',
    run: '## Travailler sur le code',
    runApp: [
      'Il faut Node.js 22.',
      '',
      '```sh',
      'npm ci',
      'npm start        # voir l’application',
      'npm test         # les tests',
      'npm run build    # la version à mettre en ligne',
      '```',
    ],
    runOther: 'Les commandes sont celles du dépôt : lis son README.',
    branches: 'La branche `staging` reçoit les changements ; `main` est ce qui est en ligne.',
    publish: '## Mettre en ligne sans Pono',
    publishSteps: [
      'Fusionne `staging` dans `main`.',
      'Chez l’hébergeur, lance un déploiement de la branche `main`.',
      'Vérifie la page d’accueil.',
    ],
    publishNote:
      'Avant un changement de la base, fais-en une copie. Pono le faisait à chaque mise en ligne.',
    noSite: 'Rien n’est en ligne par Pono : le site est à créer chez l’hébergeur de ton choix.',
    restore: '## Remettre une copie de la base',
    restoreNote: 'La copie téléchargée dans Pono se remet dans une base Postgres 17 vide :',
    after: '## Après le départ',
    afterSteps: [
      'Change le mot de passe des bases chez leur hébergeur, puis `DATABASE_URL` dans les variables du site : Pono l’a connu.',
      'Retire l’accès de Pono au dépôt, dans les réglages du compte qui le possède.',
      'Garde la clé de lecture du dépôt donnée à l’hébergeur : le site se construit avec elle.',
    ],
  },
  en: {
    title: (name: string) => `# ${name}: handover sheet`,
    made: (day: string) => `Written on ${day}. No secret value is in this sheet.`,
    where: '## Where everything is',
    head: '| Thing | Where | Whose |\n| --- | --- | --- |',
    code: 'Code',
    you: "the project's owner",
    pono: "Pono's account, to take back before leaving",
    account: (label: string) => `account “${label}”`,
    database: { production: 'Production database', staging: 'Staging database' },
    atPono: 'at Pono',
    site: { production: 'Live version', staging: 'Test version' },
    domain: 'Domain',
    domainOn: 'in service, managed where the domain was bought',
    domainOff: 'not in service yet',
    keys: "## The application's keys",
    keysNote: "Only their names. The production values are in the site's variables, at the host.",
    keysHead: '| Name | What for |\n| --- | --- |',
    use: {
      DATABASE_URL: "the database's address",
      APP_URL: "the site's public address",
      APP_STAGE: 'telling the test version from the live one',
    } as Record<string, string>,
    given: 'key given to the project',
    signals: 'tells Pono about errors; to remove once gone',
    run: '## Working on the code',
    runApp: [
      'You need Node.js 22.',
      '',
      '```sh',
      'npm ci',
      'npm start        # see the application',
      'npm test         # the tests',
      'npm run build    # the version to put online',
      '```',
    ],
    runOther: "The commands are the repository's own: read its README.",
    branches: 'The `staging` branch receives changes; `main` is what is online.',
    publish: '## Going live without Pono',
    publishSteps: [
      'Merge `staging` into `main`.',
      'At the host, start a deployment of the `main` branch.',
      'Check the home page.',
    ],
    publishNote: 'Copy the database before changing it. Pono did so at each release.',
    noSite: 'Nothing is online through Pono: the site is to be created at the host you choose.',
    restore: '## Putting a copy of the database back',
    restoreNote: 'The copy downloaded from Pono goes into an empty Postgres 17 database:',
    after: '## After leaving',
    afterSteps: [
      "Change the databases' password at their host, then `DATABASE_URL` in the site's variables: Pono knew it.",
      "Remove Pono's access to the repository, in the settings of the account that owns it.",
      "Keep the repository's reading key given to the host: the site is built with it.",
    ],
  },
} as const;

/** One cell: what a person wrote must not draw another column. */
const cell = (text: string) => text.replace(/\s+/g, ' ').replaceAll('|', '\\|');

/** The handover sheet: only facts of this project, and names, never values. */
export function sheetText(facts: SheetFacts, language: Language): string {
  const w = WORDS[language];
  const row = (...cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
  const steps = (lines: readonly string[]) => lines.map((l, i) => `${i + 1}. ${l}`);
  const live = facts.sites.length > 0;
  const names = [...new Set(facts.keys.map((k) => k.name))];
  const own = live ? facts.variables.filter((v) => !names.includes(v)) : ['DATABASE_URL'];
  const kept = facts.databases.every((d) => d.owner === 'person');
  return [
    w.title(cell(facts.name)),
    ...(facts.idea ? ['', cell(facts.idea)] : []),
    '',
    w.made(facts.day),
    '',
    w.where,
    '',
    w.head,
    ...(facts.repository ? [row(w.code, facts.repository.url, w.you)] : []),
    ...facts.databases.map((d) =>
      row(
        w.database[d.stage],
        d.page ?? w.atPono,
        d.owner === 'person' ? w.account(d.account ?? '') : w.pono,
      ),
    ),
    ...facts.sites.map((s) => row(w.site[s.stage], s.address, w.account(s.account))),
    ...(facts.domain
      ? [row(w.domain, facts.domain.name, facts.domain.inService ? w.domainOn : w.domainOff)]
      : []),
    '',
    w.keys,
    '',
    w.keysNote,
    '',
    w.keysHead,
    ...own.map((v) => row(`\`${v}\``, w.use[v] ?? (forPono(v) ? w.signals : w.given))),
    ...names.map((n) => row(`\`${n}\``, w.given)),
    '',
    w.run,
    '',
    ...(facts.starter ? w.runApp : [w.runOther]),
    '',
    w.branches,
    '',
    w.publish,
    '',
    ...(live ? [...steps(w.publishSteps), '', w.publishNote] : [w.noSite]),
    ...(facts.copies
      ? ['', w.restore, '', w.restoreNote, '', '```sh', 'psql "$DATABASE_URL" -f copy.sql', '```']
      : []),
    '',
    w.after,
    '',
    ...steps(kept ? w.afterSteps : w.afterSteps.slice(1)),
    '',
  ].join('\n');
}
