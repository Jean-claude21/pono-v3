import { defineTexts } from '@/platform/i18n.ts';

export const feedbackTexts = defineTexts({
  fr: {
    open: 'Donner mon avis',
    title: 'Ton avis nous aide',
    kind: 'De quoi s’agit-il ?',
    problem: 'Un problème',
    idea: 'Une idée',
    liked: 'Ce qui me plaît',
    words: 'Dis-le avec tes mots',
    website: 'Laisse ce champ vide',
    privacy:
      'Seuls ton message et la page où tu es sont gardés, douze mois, pour améliorer l’application. N’écris pas d’information personnelle.',
    privacyLink: 'Confidentialité',
    send: 'Envoyer',
    sending: 'Envoi…',
    close: 'Fermer',
    sent: 'Merci, ton avis est arrivé.',
    problem_words: 'Écris au moins quelques mots.',
    later: 'Beaucoup d’avis arrivent en ce moment. Réessaie dans une minute.',
    failed: 'Ton avis n’est pas parti. Réessaie dans un moment.',
  },
  en: {
    open: 'Give feedback',
    title: 'Your feedback helps',
    kind: 'What is it about?',
    problem: 'A problem',
    idea: 'An idea',
    liked: 'Something I like',
    words: 'Say it in your words',
    website: 'Leave this field empty',
    privacy:
      'Only your message and the page you are on are kept, for twelve months, to improve the application. Do not write personal information.',
    privacyLink: 'Privacy',
    send: 'Send',
    sending: 'Sending…',
    close: 'Close',
    sent: 'Thank you, your feedback has arrived.',
    problem_words: 'Write a few words at least.',
    later: 'A lot of feedback is arriving. Try again in a minute.',
    failed: 'Your feedback did not leave. Try again in a moment.',
  },
});
