/** The calendar address's token: 32 random bytes in base64url (43 characters), then `.ics`. */
export const CALENDAR_FILE = /^([A-Za-z0-9_-]{43})\.ics$/;

/** The calendar's words, read in the console's messages (French and English). */
export const CALENDAR_MESSAGES = {
  calendar: 'roadmap_ics_calendar',
  milestone: 'roadmap_ics_milestone',
  due: 'roadmap_ics_due',
  notBefore: 'roadmap_ics_not_before',
} as const;

export type Locale = 'fr' | 'en';
export const asLocale = (value: unknown): Locale => (value === 'en' ? 'en' : 'fr');
