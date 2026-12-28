import { BRANDS, CODE_BRAND, type IconName } from '@pono/design';
import type { AutonomySettings, CodingAgent, StepLevel } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import type { FactoryRead } from './useFactory.ts';
import { SOURCES, type Source } from './layout.ts';

type Text = () => string;
interface Station {
  name: Text;
  sub: Text;
  icon: IconName;
  note: Text;
}

/** Every station but the checks, which come from their catalog. */
export const STATIONS: Record<string, Station> = {
  word: { name: m.factory_word, sub: m.factory_word_sub, icon: 'i-msg', note: m.factory_word_note },
  plan: {
    name: m.factory_plan,
    sub: m.factory_plan_sub,
    icon: 'i-clock',
    note: m.factory_plan_note,
  },
  issue: {
    name: m.factory_issue,
    sub: m.factory_issue_sub,
    icon: BRANDS[CODE_BRAND]!.icon,
    note: m.factory_issue_note,
  },
  crash: {
    name: m.factory_crash,
    sub: m.factory_crash_sub,
    icon: 'i-alert',
    note: m.factory_crash_note,
  },
  figure: {
    name: m.factory_figure,
    sub: m.factory_figure_sub,
    icon: 'i-chart',
    note: m.factory_figure_note,
  },
  sort: {
    name: m.factory_sort,
    sub: m.factory_sort_sub,
    icon: 'i-sliders',
    note: m.factory_sort_note,
  },
  spec: {
    name: m.factory_spec,
    sub: m.factory_spec_sub,
    icon: 'i-list',
    note: m.factory_spec_note,
  },
  yes_plan: {
    name: m.factory_yes,
    sub: m.factory_yes_plan,
    icon: 'i-check',
    note: m.factory_yes_plan_note,
  },
  build: {
    name: m.factory_build,
    sub: m.factory_build_sub,
    icon: 'i-spark',
    note: m.factory_build_note,
  },
  test: { name: m.factory_test, sub: m.factory_test_sub, icon: 'i-box', note: m.factory_test_note },
  yes_live: {
    name: m.factory_yes,
    sub: m.factory_yes_live,
    icon: 'i-check',
    note: m.factory_yes_live_note,
  },
  online: {
    name: m.factory_online,
    sub: m.factory_online_sub,
    icon: 'i-send',
    note: m.factory_online_note,
  },
  measure: {
    name: m.factory_measure,
    sub: m.factory_measure_sub,
    icon: 'i-chart',
    note: m.factory_measure_note,
  },
};

export const CHECK_ICON: Record<string, IconName> = {
  tests: 'i-flask',
  look: 'i-camera',
  safety: 'i-shield',
  second: 'i-eye',
  load: 'i-users',
};
export const LEVEL_NAME: Record<StepLevel, Text> = {
  off: m.check_off,
  warn: m.check_warn,
  block: m.check_block,
};

export const isSource = (id: string): id is Source => (SOURCES as readonly string[]).includes(id);

/** What the factory listens to, read from the settings that really decide. */
export function listening({
  autonomy: { settings },
  sources,
}: FactoryRead): Record<Source, boolean> {
  return {
    word: true,
    plan: settings.listens.plan,
    issue: sources?.issues ?? false,
    crash: settings.production !== 'signal',
    figure: settings.listens.figure,
  };
}

export type Agent = CodingAgent;
/** The linked agents, the one that starts first. */
export const inOrder = (agents: readonly Agent[], first: AutonomySettings['first']): Agent[] =>
  first && agents.includes(first) ? [first, ...agents.filter((a) => a !== first)] : [...agents];
