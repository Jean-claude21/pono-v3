import { createServerFn } from '@tanstack/react-start';
import { db } from '@/platform/db.ts';
import { checkFeedback, createGate, type Said } from './domain.ts';
import { keepFeedback } from './store.ts';

const mayPass = createGate();

/** Pono shows it to the person who owns the application. Kept already: a silence here loses nothing. */
async function tellPono({ kind, words, page }: Said): Promise<void> {
  const url = process.env.PONO_FEEDBACK_URL;
  if (!url) return;
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: words.slice(0, 160), kind, words, page }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}

export const sendFeedback = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<'sent' | 'words' | 'later'> => {
    const said = checkFeedback(data);
    if (!said) return 'words';
    if (!mayPass()) return 'later';
    await keepFeedback(db(), said);
    await tellPono(said);
    return 'sent';
  });
