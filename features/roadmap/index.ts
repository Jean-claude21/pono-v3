import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export { asLocale, CALENDAR_FILE, CALENDAR_MESSAGES, type Locale } from './domain.ts';
export { calendarOf, makeCalendar, roadmapOf, type RoadmapDeps } from './application.ts';
export { roadmapRoutes, type RoadmapRoutesOptions } from './server.ts';
export const ROADMAP_MIGRATIONS: MigrationSource = {
  scope: 'roadmap',
  dir: join(import.meta.dirname, 'migrations'),
};
