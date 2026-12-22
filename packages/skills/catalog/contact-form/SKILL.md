---
name: contact-form
description: 'Make a contact or quote form that really sends, end to end. Use when a site has a form visitors fill in.'
---

# A contact form that works

A form that shows « temporarily unavailable » is a broken promise. Finish it, or say what is missing.

Start from the ready feature **contact** (`~/.pono/features/contact/README.md`); it needs **emails**.

- Check on the server, never only in the browser: required fields, a real e-mail shape, a length limit
  on every field.
- The sender is the site; the visitor's address goes in `reply_to`.
- One clear answer for each case: sent, invalid (which field), unavailable (another way to reach the
  person, that they gave). A reply delay only if the person confirmed one.
- No message kept in the browser or in a log. Under the form, what the data is for, with a link to the
  privacy page.
- A visible label for each field, errors beside their field and announced, a button that names its
  action and shows that it is sending.
- Against spam: a hidden field and a minimum time on the page. A captcha only if spam really arrives.
- Try it: send a message, then look at what the visitor sees, sent and refused.
