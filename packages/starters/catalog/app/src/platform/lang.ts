import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { pickLang } from './i18n.ts';

/** Read on the server, so the first page already comes in the right language. */
export const getLang = createServerFn({ method: 'GET' }).handler(async () =>
  pickLang(getRequestHeader('cookie'), getRequestHeader('accept-language')),
);
