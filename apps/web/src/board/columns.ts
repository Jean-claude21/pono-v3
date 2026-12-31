import type { BoardCard } from '@pono/contracts';

/**
 * The four columns the person reads (071): what they choose, what the agent does, what waits for
 * their yes, what is delivered and measured. `next` and `kept` stand under a line of their own.
 */
export const COLUMNS = ['decide', 'doing', 'yes', 'measure'] as const;
export type Column = (typeof COLUMNS)[number];
export type Place = { column: Column; under?: 'next' | 'kept' };

/** Each card in one column, and in one only. */
export function placeOfCard(
  card: Pick<BoardCard, 'lane' | 'waiting' | 'start' | 'measuring'>,
): Place {
  if (card.lane === 'you') return { column: card.waiting?.kind === 'review' ? 'yes' : 'decide' };
  if (card.lane === 'todo')
    return card.start?.failure ? { column: 'decide' } : { column: 'doing', under: 'next' };
  if (card.lane === 'doing') return { column: 'doing' };
  return card.lane === 'effect' || card.measuring
    ? { column: 'measure' }
    : { column: 'measure', under: 'kept' };
}
