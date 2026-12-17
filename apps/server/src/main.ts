// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { createDatabase, loadConfig, pingDatabase } from '@pono/platform';
import { createApp } from './app.ts';

const config = loadConfig(process.env);
const db = config.DATABASE_URL
  ? createDatabase(config.DATABASE_URL, (error) =>
      console.error('database idle error', error.message),
    )
  : undefined;

const app = createApp(db ? { pingDatabase: () => pingDatabase(db) } : {});

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  console.log(`pono server listening on :${port}`);
});
