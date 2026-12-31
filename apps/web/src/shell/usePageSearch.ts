import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { PageSearch } from './Tabs.tsx';

/**
 * The tab and the view of a page, shown at once and written in the address: the page never waits
 * for the navigation, and back, reload and a shared link find the same tab (spec 038b).
 */
export function usePageSearch(search: PageSearch) {
  const navigate = useNavigate();
  const [at, setAt] = useState<PageSearch>(search);
  useEffect(
    () =>
      setAt({
        ...(search.tab ? { tab: search.tab } : {}),
        ...(search.view ? { view: search.view } : {}),
      }),
    [search.tab, search.view],
  );
  function go(next: PageSearch, replace = false, hash?: string) {
    setAt(next);
    void navigate({
      to: '.',
      search: next as never,
      replace,
      resetScroll: false,
      ...(hash ? { hash } : {}),
    });
  }
  return { ...at, go };
}
