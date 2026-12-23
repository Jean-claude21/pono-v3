import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { faultOf, tell } from '@/platform/errors.ts';

/** Every request of the server passes here: what breaks is told, then goes on as before. */
const watched = createMiddleware().server(async ({ next, request }) => {
  try {
    const result = await next();
    const { status, headers } = result.response;
    // A page that breaks is told by the browser, which knows the error.
    if (status >= 500 && !headers.get('content-type')?.includes('text/html'))
      await tell(faultOf(new Error(`${request.method} answered ${status}`), request.url));
    return result;
  } catch (error) {
    await tell(faultOf(error, request.url));
    throw error;
  }
});

/** The server functions, where the real place of an error is known; its page, not its own address. */
const watchedFunction = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    const { url, headers } = getRequest();
    const called = new URL(url).pathname.startsWith('/_serverFn');
    await tell(faultOf(error, (called && headers.get('referer')) || url));
    throw error;
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [
    // With a start.ts of our own, the framework no longer adds this protection by itself.
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' }),
    watched,
  ],
  functionMiddleware: [watchedFunction],
}));
