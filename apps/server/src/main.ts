// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { accountsRoutes, type IdentityProvider } from '@pono/accounts';
import { devIdentity } from '@pono/adapter-dev-identity';
import { githubIdentity } from '@pono/adapter-github';
import { keysRoutes } from '@pono/keys';
import {
  bypassesRowLevelSecurity,
  createDatabase,
  createLogger,
  createVault,
  loadConfig,
  pingDatabase,
} from '@pono/platform';
import { createApp } from './app.ts';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const db = config.DATABASE_URL
  ? createDatabase(config.DATABASE_URL, (error) => log.warn('database idle error', { error }))
  : undefined;

// Row level security only protects accounts from each other if the server's role obeys it.
if (db && (await bypassesRowLevelSecurity(db))) {
  if (config.NODE_ENV === 'production') {
    log.error('the database role bypasses row level security; refusing to start');
    process.exit(1);
  }
  log.warn('the database role bypasses row level security (allowed outside production)');
}

// The vault seals agent connections; without its key, connecting an agent is refused.
const vault = config.PONO_SECRETS_KEY ? createVault(config.PONO_SECRETS_KEY) : undefined;
if (!vault) log.warn('PONO_SECRETS_KEY is not set: agents cannot be connected');

const providers: IdentityProvider[] = [];
if (config.PONO_GITHUB_CLIENT_ID && config.PONO_GITHUB_CLIENT_SECRET) {
  providers.push(
    githubIdentity({
      clientId: config.PONO_GITHUB_CLIENT_ID,
      clientSecret: config.PONO_GITHUB_CLIENT_SECRET,
    }),
  );
}
if (config.PONO_DEV_SIGN_IN === '1' && config.NODE_ENV !== 'production') {
  providers.push(devIdentity());
}

const app = createApp(
  db
    ? {
        pingDatabase: () => pingDatabase(db),
        features: [
          accountsRoutes({
            db,
            providers,
            adminLogins: config.PONO_ADMIN_LOGINS,
            publicUrl: config.PONO_PUBLIC_URL,
            log,
          }),
          keysRoutes({ db, vault, publicUrl: config.PONO_PUBLIC_URL }),
        ],
      }
    : {},
);

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('pono server listening', { port, providers: providers.map((p) => p.id) });
});
