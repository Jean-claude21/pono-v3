import type { PageSearch } from './Tabs.tsx';

/** The five tabs of a project (071). */
export const TABS = ['goal', 'work', 'app', 'tools', 'settings'] as const;
export type Tab = (typeof TABS)[number];

/** The roadmap's own views, inside « Work ». */
export const ROAD = ['phases', 'calendar', 'milestones', 'text'] as const;
export const isRoad = (view: string | undefined) =>
  (ROAD as readonly string[]).includes(view ?? '');
export const PROJECT_VIEW = 'project';
export const FACTORY_VIEW = 'factory';

const at = (tab: Tab, view?: string): PageSearch => ({ tab, ...(view ? { view } : {}) });

/**
 * Where an address of the eight former tabs leads now: links live on in e-mails, chats and
 * assistants, so none of them may break.
 */
export function placeOf({ tab, view }: PageSearch): PageSearch {
  switch (tab) {
    case 'overview':
      return at('goal');
    case 'improve':
      return at('goal', view);
    case 'plan':
      return at('work', view === 'board' ? undefined : isRoad(view) ? view : 'phases');
    case 'specs':
      return at('work', view === 'board' ? undefined : view);
    case 'publish':
      return at('app');
    case 'factory':
      return at('settings', view ?? FACTORY_VIEW);
    default:
      return { ...(tab ? { tab } : {}), ...(view ? { view } : {}) };
  }
}

/** Anchors written before the tabs (spec 038b), and those that moved since. */
const ANCHOR: Record<string, PageSearch> = {
  '#secrets': at('tools', 'secrets'),
  '#photos': at('tools', 'photos'),
  '#skills': at('tools', 'skills'),
  '#tools': at('tools', 'tools'),
  '#goals': at('goal'),
  '#loops': at('goal'),
  '#measures': at('goal', 'figures'),
  '#signals': at('app'),
  '#checks': at('settings', FACTORY_VIEW),
  '#autonomy': at('settings'),
  '#handover': at('settings'),
  '#help': at('settings'),
};
export const anchorOf = (hash: string): PageSearch | undefined => ANCHOR[hash];
