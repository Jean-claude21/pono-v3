import type { BridgeConnector, BridgeEntry } from './ports.ts';

/**
 * The real link to a sandbox's bridge, over WebSocket (Node's own client). The key travels as a
 * query parameter of an HTTPS address; the bridge refuses any connection without it.
 */
export function webSocketBridge(): BridgeConnector {
  return {
    connect({ url, key, since, onEntry, onClose }) {
      const address = new URL(url);
      address.protocol = address.protocol === 'http:' ? 'ws:' : 'wss:';
      address.searchParams.set('key', key);
      address.searchParams.set('since', String(since));
      const socket = new WebSocket(address);
      let opened = false;
      let closing = false;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          socket.close();
          reject(new Error('bridge_timeout'));
        }, 20_000);
        socket.addEventListener('open', () => {
          opened = true;
          clearTimeout(timer);
          resolve({
            send: (message) => socket.send(JSON.stringify(message)),
            close: () => {
              closing = true;
              socket.close();
            },
          });
        });
        socket.addEventListener('message', (event) => {
          try {
            onEntry(JSON.parse(String(event.data)) as BridgeEntry);
          } catch {
            // a line that is not JSON is ignored
          }
        });
        socket.addEventListener('close', () => {
          clearTimeout(timer);
          if (!opened) reject(new Error('bridge_refused'));
          else if (!closing) onClose();
        });
        socket.addEventListener('error', () => undefined);
      });
    },
    async health(url) {
      try {
        const answer = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(8000) });
        if (!answer.ok) return null;
        const body = (await answer.json()) as {
          seq?: number;
          agent?: string | null;
          version?: string;
        };
        return {
          seq: Number(body.seq ?? 0),
          agent: body.agent ?? null,
          version: body.version ?? null,
        };
      } catch {
        return null;
      }
    },
  };
}
