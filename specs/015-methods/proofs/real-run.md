# 015 — essai réel du 2026-12-20 (projet essai-015)

## frame_project sans méthode puis avec « booking »

```
Methods (pick the one that fits the idea, then call frame_project with its id):
- showcase: Showcase site. Present an activity, a place or a person, and be contacted.
- booking: Appointments and bookings. People book a time, a table, a room or a service.
- shop: Online shop. Sell products or services online.
- accounts: Application with accounts. People sign in and each keeps their own data (a service, a member area, a SaaS).
- internal: Internal tool. A team manages its work: stock, clients, orders, planning, reports.
- other: Something else. None of the other methods fits.
- studio-maquette: Studio : maquette d’abord (the person's own). Sites de clients du studio : rien n’est codé avant que le client ait validé la maquette.
The person may also write their own method: save_method.

Appointments and bookings (booking). People book a time, a table, a room or a service.

Questions (only those the idea leaves open):
1. Who is it for (the people who book, and the owner)?
2. What is booked, for how long, and who confirms it?
3. Is there a payment or a deposit, and what happens on a cancellation?
4. How are people told (email, text message), and when?
5. How will you know it works (one or two signs)?

Phases (the workflow of this method; adjust them with the person):
1. Booking works: A visitor sees free times and books one; the owner sees the bookings. Specs: Services and opening hours; Booking a time; The owner's bookings.
2. Around the booking: Confirmations and reminders are sent; cancelling works. Specs: Confirmation and reminder; Cancel or move a booking.
3. Online: Legal pages, the site at its address, the first real bookings. Specs: Legal pages; Address and launch.

Requirements the agent will follow:
- Two people can never book the same time.

Ask only the questions the idea leaves open, in one message (five at most; none if the idea is already precise).
Then show the brief in five short lines (for whom, main uses, success, tone, to avoid) and the phases, in the person's language.
Adjust with the person. When they agree, call start_project with name, idea, method, brief and phases (the phases below unless the person changed them).
```

## start_project avec la méthode personnelle « studio-maquette »

```
Project « essai-015 » is ready (essai-015): repository with its brief and plan, production and staging databases.
Method: Studio : maquette d’abord
Plan: phase 1 of 3, « Maquette »; first specs: Maquette de l’accueil; Maquette des pages.
```

## brief.md (staging)

```
# Brief

## Idea

Le site de l’atelier de céramique Terre Douce : présenter les pièces et les cours, et être contacté pour une inscription.

## Method

Studio : maquette d’abord

## For whom

Les habitants du quartier qui veulent suivre un cours, et l’atelier qui gère les inscriptions.

## Main uses

- Voir les cours et leurs horaires
- Voir les pièces de l’atelier
- Demander une inscription

## Success

Des demandes d’inscription arrivent chaque semaine.

## Tone and style

Chaleureux, artisanal, beaucoup de photos.
```

## .pono/method.yaml (staging)

```
# A method written with Pono (spec 015).
version: 1
id: studio-maquette
label: "Studio : maquette d’abord"
when: "Sites de clients du studio : rien n’est codé avant que le client ait validé la maquette."
questions:
  - Quel client, et qui valide ?
  - Quelles pages et quel parcours principal ?
  - Quels contenus existent (textes, photos, charte) ?
  - Quels sites le client aime ?
  - Quelle date de mise en ligne ?
phases:
  - title: Maquette
    exit: La maquette de chaque page est validée par le client.
    specs:
      - Maquette de l’accueil
      - Maquette des pages
  - title: Construction
    exit: Les pages reproduisent la maquette validée, sur téléphone d’abord.
    specs:
      - Pages du site
      - Formulaire de contact
  - title: Livraison
    exit: Pages légales, adresse, passation au client.
    specs:
      - Pages légales
      - Mise en ligne
requirements:
  - Aucune page n’est codée sans sa maquette validée dans le dépôt (dossier maquettes/).
  - Chaque page est vérifiée sur téléphone et sur ordinateur avant la PR.
```

## Première spec prévue construite : PR #1

```

Checked by Pono:
- 1 commit(s), 4 file(s), +89 / -2 lines
- no CI file, no secret, size under the limit
- .pono/plan.yaml reads well. Plan: phase 1 of 3, « Maquette » — 1/6 specs done — next: p1.2 « Maquette des pages » (todo)
- the application answers in the sandbox (HTTP 404)
.pono/plan.yaml
DECISIONS.md
LEARNINGS.md
maquettes/accueil.html

phases:
  - id: "p1"
    title: "Maquette"
    exit: "La maquette de chaque page est validée par le client."
    specs:
      - id: "001"
        name: "Maquette de l’accueil"
        state: done
      - id: "p1.2"
        name: "Maquette des pages"
```
