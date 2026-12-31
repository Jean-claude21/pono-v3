/**
 * How the person looks at the console (071): plain words or code details, the menu open or shut.
 * Both live in cookies and stand on <html> before the first paint, so nothing blinks.
 */
export const MODES = ['simple', 'tech'] as const;
export type Mode = (typeof MODES)[number];
export type Side = 'open' | 'shut';

export const VIEW_BOOT_SCRIPT = `(function(){var c=document.cookie,d=document.documentElement.dataset;d.mode=/(?:^|; )pono_mode=tech/.test(c)?'tech':'simple';d.side=/(?:^|; )pono_side=shut/.test(c)?'shut':'open'})()`;

const keep = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

export const modeNow = (): Mode =>
  document.documentElement.dataset.mode === 'tech' ? 'tech' : 'simple';
export function chooseMode(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  keep('pono_mode', mode);
  window.dispatchEvent(new Event('pono:mode'));
}

export const sideNow = (): Side =>
  document.documentElement.dataset.side === 'shut' ? 'shut' : 'open';
export function toggleSide(): Side {
  const next = sideNow() === 'shut' ? 'open' : 'shut';
  document.documentElement.dataset.side = next;
  keep('pono_side', next);
  return next;
}
