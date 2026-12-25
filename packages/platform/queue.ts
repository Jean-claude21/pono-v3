/** One thing at a time for each key, in the order they came; a failure stops nobody behind it. */
export function createQueue() {
  const queues = new Map<string, Promise<unknown>>();
  return <T>(key: string, act: () => Promise<T>): Promise<T> => {
    const before = queues.get(key) ?? Promise.resolve();
    const next = before.catch(() => undefined).then(act);
    queues.set(key, next);
    void next
      .catch(() => undefined)
      .then(() => {
        if (queues.get(key) === next) queues.delete(key);
      });
    return next;
  };
}
