/**
 * One request carried to the API and its answer back. An API that does not answer (a restart, a cut
 * connection) is an answer too: thrown, it stopped the whole console (076).
 */
export async function relay(api: string, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half';
  }
  try {
    return await fetch(`${api}${url.pathname}${url.search}`, init);
  } catch {
    return Response.json(
      { error: { code: 'unavailable' } },
      { status: 502, headers: { 'retry-after': '5', 'cache-control': 'no-store' } },
    );
  }
}
