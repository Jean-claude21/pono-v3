# 027 — rapport

| #   | Critère                                                                                | Résultat | Preuve                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Liste à valider, à relire (verdict), bloquées, secrets ; siens ; plus ancienne d'abord | réussi   | `inbox.test.ts` C1 (y compris : en attente de limite, en vérification et en file ne sont pas « arrêtées ») ; console : 14 attentes sur 9 projets, `full-fr-desktop.webp` |
| C2  | Bilan, livraison, blocage, secret : un e-mail chacun, une fois                         | réussi   | `inbox.test.ts` C2 ; `specs.test.ts` (onWaiting au verdict, à la proposition du bilan) ; `secrets.test.ts` (onAsked une fois pour l'agent)                               |
| C3  | Proposée par la personne : aucun e-mail                                                | réussi   | `specs.test.ts` : rien pour une proposition console ou un lancement par la personne ; `secrets.test.ts` : rien pour l'assistant                                          |
| C4  | Coupés : rien ; sans clé : rien, rien ne casse                                         | réussi   | `inbox.test.ts` C2, C4 ; console sans adresse e-mail : pas d'interrupteur (`empty-fr-desktop.webp`)                                                                      |
| C5  | Français puis anglais, lien vers l'endroit où décider                                  | réussi   | `inbox.test.ts` C5 ; le lien d'une ligne ouvre la page de la spec (essai dans la console)                                                                                |
| C6  | Bureau et téléphone, sans débordement, vide et plein                                   | réussi   | 8 captures sans débordement (fr, en) ; `full-fr-phone.webp`, `empty-en-phone.webp`, `switch-fr-desktop.webp` ; Impeccable detect : rien                                  |
| C7  | Essai réel : un e-mail reçu                                                            | réussi   | `notifyWaiting` réel (vraie clé) sur le secret demandé d'essai-c9 : « sent », puis « skipped » au second appel ; état chez le service d'envoi : `delivered`              |
| C8  | `pnpm check` et suite complète                                                         | réussi   | `pnpm check` 0 ; suite 265 réussis + 1 dépassement de 60 s sous charge (`work.test.ts`), le fichier seul 21/21 ; CI de la PR                                             |

Interrupteur essayé dans la console par le tunnel : coupé (réglage `false`), gardé après
rechargement, remis (`true`). Depuis `localhost`, l'écriture est refusée (403) : l'API n'accepte
que son adresse publique, comme voulu.

Constat corrigé pendant la spec : une spec dont le travail attend la limite de son agent
apparaissait « Arrêtée » ; elle reprend seule, donc elle n'attend personne. Même chose pendant la
vérification (le build est fini, le vérificateur tourne).

Confidentialité mise à jour (fr, en) : les e-mails « À décider », le réglage, la marque de chaque
envoi, et le service d'envoi nommé.
