import { createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Seals secrets (agent connections, later app secrets) with AES-256-GCM under one master key
 * (PONO_SECRETS_KEY, 32 bytes in base64). The context (`aad`) binds a sealed value to its owner
 * and use: a value copied to another account or agent no longer opens.
 */
export interface Vault {
  seal(plaintext: string, context: string): string;
  open(sealed: string, context: string): string;
}

function masterKeyOf(base64: string): Buffer {
  const key = Buffer.from(base64, 'base64');
  if (key.length !== 32) throw new Error('PONO_SECRETS_KEY must be 32 bytes in base64');
  return key;
}

/**
 * A pass Pono can say again without keeping it: the same context gives the same one, and it opens nothing
 * sealed. For what a site must recognise Pono by.
 */
export const createPasses = (masterKeyBase64: string) => {
  const key = createHmac('sha256', masterKeyOf(masterKeyBase64)).update('passes').digest();
  return (context: string) => createHmac('sha256', key).update(context).digest('base64url');
};

const VERSION = 'v1';

export function createVault(masterKeyBase64: string): Vault {
  const key = masterKeyOf(masterKeyBase64);
  return {
    seal(plaintext, context) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
    },
    open(sealed, context) {
      const [version, payload] = sealed.split(':');
      if (version !== VERSION || !payload) throw new Error('unknown sealed format');
      const raw = Buffer.from(payload, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    },
  };
}
