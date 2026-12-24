import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * The application's own figures (ready feature « figures »): totals Pono asks for when somebody looks, at
 * most once an hour. Totals only: never a name, an e-mail, an order or a row.
 */
export interface Period {
  from: Date;
  /** Not included. */
  to: Date;
}

export interface Figure {
  /** Lower case letters, digits and `_`; it never changes once online. */
  key: string;
  /** At most 60 characters each. */
  name: { fr: string; en: string };
  /** A share goes from 0 to 1; money is in the currency's unit. */
  unit: 'count' | 'share' | 'seconds' | 'money';
  /** With `money` only: XOF, EUR… One figure per currency. */
  currency?: string;
  /** Which way is good news. */
  better: 'up' | 'down';
  /** One query, for the days given; null when it cannot be known. */
  read(period: Period): Promise<number | null>;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

const dateOf = (raw: string | null) => {
  const date = new Date(raw ?? '');
  return Number.isNaN(+date) ? null : date;
};

const LONGEST = 400 * 86_400_000;

/** Without Pono's pass nothing is said, and nothing is read. */
export async function answerFigures(
  request: Request,
  figures: readonly Figure[],
  pass = process.env.PONO_FIGURES_TOKEN,
): Promise<Response> {
  if (!pass) return new Response(null, { status: 404 });
  const given = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(digest(given), digest(`Bearer ${pass}`)))
    return new Response(null, { status: 401 });
  const asked = new URL(request.url).searchParams;
  const [from, middle, to] = ['from', 'middle', 'to'].map((name) => dateOf(asked.get(name)));
  if (!from || !middle || !to || from >= middle || middle >= to || +to - +from > LONGEST)
    return new Response(null, { status: 400 });
  // One that fails is unknown: the others are still told.
  const read = (figure: Figure, period: Period) =>
    Promise.resolve()
      .then(() => figure.read(period))
      .catch((error: unknown) => {
        console.error(`figure ${figure.key}`, error instanceof Error ? error.message : 'failed');
        return null;
      });
  const told = await Promise.all(
    figures.map(async (figure) => ({
      key: figure.key,
      name: figure.name,
      unit: figure.unit,
      ...(figure.currency ? { currency: figure.currency } : {}),
      better: figure.better,
      now: await read(figure, { from: middle, to }),
      before: await read(figure, { from, to: middle }),
    })),
  );
  return Response.json({ figures: told }, { headers: { 'cache-control': 'no-store' } });
}
