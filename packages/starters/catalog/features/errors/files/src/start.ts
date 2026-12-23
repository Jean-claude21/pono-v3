import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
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

export const startInstance = createStart(() => ({
  requestMiddleware: [
    // With a start.ts of our own, the framework no longer adds this protection by itself.
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' }),
    watched,
  ],
}));
