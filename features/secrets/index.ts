import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  checkHost,
  checkName,
  checkValue,
  envCheckCommand,
  envFile,
  envMismatches,
  SECRET_LIMIT,
  SECRET_VALUE_MAX,
  secretsNote,
  shellQuote,
  type SecretScope,
} from './domain.ts';
export {
  developmentSecrets,
  dismissRequest,
  listSecrets,
  releaseSecrets,
  removeSecret,
  requestSecret,
  requestSecretFor,
  secretsChangedSince,
  secretValues,
  setSecret,
  type Asked,
  type SecretsDeps,
} from './application.ts';
export { secretsRoutes, type SecretsRoutesOptions } from './server.ts';
export const SECRETS_MIGRATIONS: MigrationSource = {
  scope: 'secrets',
  dir: join(import.meta.dirname, 'migrations'),
};
