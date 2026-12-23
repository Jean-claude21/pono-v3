// The built application as one function; the host serves the files of dist/client first.
import app from '../../dist/server/server.js';

export default async function serve(request) {
  const response = await app.fetch(request);
  if (process.env.APP_STAGE !== 'staging') return response;
  // The test release stays out of the search engines.
  const headers = new Headers(response.headers);
  headers.set('x-robots-tag', 'noindex');
  return new Response(response.body, { status: response.status, headers });
}

export const config = { path: '/*', preferStatic: true };
