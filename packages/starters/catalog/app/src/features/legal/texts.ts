import type { Lang } from '@/platform/i18n.ts';
import { defineTexts, format } from '@/platform/i18n.ts';
import type { Site } from '@/site.ts';
import type { LegalPage } from './domain.ts';

export const legalTexts = defineTexts({
  fr: {
    notice: 'Mentions légales',
    privacy: 'Confidentialité',
    terms: 'Conditions d’utilisation',
    updated: 'Mis à jour le {date}',
  },
  en: {
    notice: 'Legal notice',
    privacy: 'Privacy',
    terms: 'Terms of use',
    updated: 'Updated on {date}',
  },
});

export interface Section {
  title: string;
  lines: string[];
}

/** The content of a page, from the facts only. */
export function legalSections(page: LegalPage, site: Site, lang: Lang): Section[] {
  const fr = lang === 'fr';
  const p = site.publisher;
  if (page === 'notice')
    return [
      {
        title: fr ? 'Éditeur' : 'Publisher',
        lines: [p.name, p.address, format(fr ? 'Contact : {email}' : 'Contact: {email}', p)],
      },
      { title: fr ? 'Hébergeur' : 'Host', lines: [site.host.name, site.host.address] },
    ];
  if (page === 'privacy')
    return [
      {
        title: fr ? 'Qui traite vos données' : 'Who handles your data',
        lines: [
          format(
            fr
              ? '{name} publie ce site. Pour toute question sur vos données : {email}.'
              : '{name} publishes this site. For any question about your data: {email}.',
            p,
          ),
        ],
      },
      {
        title: fr ? 'Données collectées' : 'Data collected',
        lines: site.dataUses.length
          ? site.dataUses.map((use) =>
              format(fr ? '{what} : {why} ; gardées {kept}.' : '{what}: {why}; kept {kept}.', {
                what: use.what[lang],
                why: use.why[lang],
                kept: use.kept[lang],
              }),
            )
          : [
              fr
                ? 'Ce site ne collecte aucune donnée personnelle.'
                : 'This site collects no personal data.',
            ],
      },
      {
        title: fr ? 'Cookies' : 'Cookies',
        lines: site.cookies.length
          ? [
              ...site.cookies.map((cookie) =>
                format(
                  fr
                    ? '« {name} » : {purpose}, pendant {duration}.'
                    : '“{name}”: {purpose}, for {duration}.',
                  {
                    name: cookie.name,
                    purpose: cookie.purpose[lang],
                    duration: cookie.duration[lang],
                  },
                ),
              ),
              fr
                ? 'Aucun cookie de mesure d’audience ni de publicité.'
                : 'No audience measurement or advertising cookie.',
            ]
          : [fr ? 'Ce site ne dépose aucun cookie.' : 'This site sets no cookie.'],
      },
      {
        title: fr ? 'Sous-traitants' : 'Processors',
        lines: site.processors.length
          ? site.processors.map((s) => `${s.name} (${s.country}) : ${s.purpose[lang]}`)
          : [
              fr
                ? 'Aucun service tiers ne reçoit vos données.'
                : 'No third-party service receives your data.',
            ],
      },
      {
        title: fr ? 'Vos droits' : 'Your rights',
        lines: [
          format(
            fr
              ? 'Vous pouvez demander l’accès à vos données, leur correction ou leur effacement en écrivant à {email}.'
              : 'You can ask to see, correct or delete your data by writing to {email}.',
            p,
          ),
        ],
      },
    ];
  return [
    {
      title: fr ? 'Objet' : 'Purpose',
      lines: [
        format(
          fr
            ? 'Ces conditions encadrent l’utilisation du site {site}, publié par {name}.'
            : 'These terms govern the use of the site {site}, published by {name}.',
          { site: site.name, name: p.name },
        ),
      ],
    },
    {
      title: fr ? 'Contenus' : 'Content',
      lines: [
        fr
          ? 'Les textes et images du site appartiennent à l’éditeur ou à leurs auteurs, sauf mention contraire.'
          : 'The texts and images of the site belong to the publisher or their authors, unless stated otherwise.',
      ],
    },
    {
      title: fr ? 'Contact' : 'Contact',
      lines: [format(fr ? 'Pour toute question : {email}.' : 'For any question: {email}.', p)],
    },
  ];
}
