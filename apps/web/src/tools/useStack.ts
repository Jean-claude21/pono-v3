import { useCallback, useEffect, useState } from 'react';
import type { StackResponse } from '@pono/contracts';

/** The person's default tools (spec 046); `failed` when they cannot be read. */
export function useStack() {
  const [stack, setStack] = useState<StackResponse['stack'] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch('/v1/stack', { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setStack(((await response.json()) as StackResponse).stack);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { stack, failed, load };
}
