import { defineTexts } from '@/platform/i18n.ts';

export const contactTexts = defineTexts({
  fr: {
    title: 'Nous écrire',
    name: 'Votre nom',
    email: 'Votre e-mail',
    message: 'Votre message',
    send: 'Envoyer',
    sending: 'Envoi…',
    privacy: 'Vos nom, e-mail et message servent seulement à vous répondre.',
    privacyLink: 'Confidentialité',
    sent: 'Merci, votre message est parti. Nous vous répondons par e-mail.',
    not_configured:
      'L’envoi des messages n’est pas encore en place : votre message n’est pas parti.',
    failed: 'Votre message n’est pas parti. Réessayez dans un moment.',
    problem_name: 'Écrivez votre nom.',
    problem_email: 'Cette adresse e-mail ne semble pas valable.',
    problem_message: 'Écrivez un message (5 caractères au moins).',
  },
  en: {
    title: 'Write to us',
    name: 'Your name',
    email: 'Your e-mail',
    message: 'Your message',
    send: 'Send',
    sending: 'Sending…',
    privacy: 'Your name, e-mail and message are only used to answer you.',
    privacyLink: 'Privacy',
    sent: 'Thank you, your message has left. We will answer by e-mail.',
    not_configured: 'Sending messages is not set up yet: your message did not leave.',
    failed: 'Your message did not leave. Try again in a moment.',
    problem_name: 'Write your name.',
    problem_email: 'This e-mail address does not look valid.',
    problem_message: 'Write a message (5 characters at least).',
  },
});
