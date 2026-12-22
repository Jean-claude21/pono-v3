/** The longest a Node timer waits; a later date is reached in steps, without touching anything. */
const MAX_WAIT = 2 ** 31 - 1;

/**
 * One alarm in memory, set on the earliest hour asked (spec 037). `run` does what is due and returns
 * the next hour, or null: with nothing planned there is no timer, so the database sleeps.
 */
export function alarm(run: () => Promise<Date | null>, onFailure: (error: unknown) => void) {
  let timer: NodeJS.Timeout | null = null;
  let next: number | null = null;

  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (next === null) return;
    timer = setTimeout(
      () => {
        if (next !== null && next > Date.now()) return arm();
        void ring();
      },
      Math.min(Math.max(next - Date.now(), 0), MAX_WAIT),
    );
    // The alarm alone never keeps the process alive.
    timer.unref();
  };

  const wakeAt = (at: Date) => {
    if (next !== null && next <= +at) return;
    next = +at;
    arm();
  };

  const ring = async () => {
    next = null;
    try {
      const after = await run();
      if (after) wakeAt(after);
    } catch (error) {
      // The planned hours are kept in the database: tried again an hour later.
      onFailure(error);
      wakeAt(new Date(Date.now() + 3_600_000));
    }
  };

  return { wakeAt, ring, planned: () => (next === null ? null : new Date(next)) };
}
