import handler from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from './paraglide/server.js';

export default {
  fetch(request: Request): Promise<Response> {
    // The language is resolved before rendering, so server-rendered text matches it.
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
