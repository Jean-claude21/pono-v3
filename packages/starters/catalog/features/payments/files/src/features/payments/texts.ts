import { defineTexts } from '@/platform/i18n.ts';

export const paymentTexts = defineTexts({
  fr: {
    title_paid: 'Paiement confirmé',
    title_pending: 'Nous confirmons votre paiement',
    title_unknown: 'Commande introuvable',
    paid: 'Merci : le paiement de « {label} » est confirmé.',
    pending:
      'Le paiement de « {label} » n’est pas encore confirmé. Si vous avez payé, la confirmation arrive dans quelques minutes : rechargez cette page.',
    unknown: 'Cette commande n’existe pas.',
    reload: 'Recharger',
    home: 'Retour à l’accueil',
    pay: 'Payer',
    paying: 'Ouverture du paiement…',
    pay_not_configured: 'Le paiement en ligne n’est pas encore en place : rien n’a été payé.',
    pay_refused: 'Le paiement n’a pas pu s’ouvrir. Réessayez dans un moment.',
    pay_already_paid: 'Cette commande est déjà payée.',
    pay_unknown_order: 'Cette commande n’existe pas.',
  },
  en: {
    title_paid: 'Payment confirmed',
    title_pending: 'We are confirming your payment',
    title_unknown: 'Order not found',
    paid: 'Thank you: the payment for “{label}” is confirmed.',
    pending:
      'The payment for “{label}” is not confirmed yet. If you paid, the confirmation comes within a few minutes: reload this page.',
    unknown: 'This order does not exist.',
    reload: 'Reload',
    home: 'Back home',
    pay: 'Pay',
    paying: 'Opening the payment…',
    pay_not_configured: 'Online payment is not set up yet: nothing was paid.',
    pay_refused: 'The payment could not open. Try again in a moment.',
    pay_already_paid: 'This order is already paid.',
    pay_unknown_order: 'This order does not exist.',
  },
});
