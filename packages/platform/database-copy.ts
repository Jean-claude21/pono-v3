import { spawn } from 'node:child_process';
import { Readable, Transform } from 'node:stream';
import pg from 'pg';

/** A copy of a Postgres database, as SQL that `psql` reads back (spec 030). */
export interface DatabaseCopies {
  /** Opens the database once: a wrong address or a changed password is said before the download. */
  check(address: string): Promise<void>;
  /** The copy as it is made; it breaks off, never ends quietly, when it could not be finished. */
  open(address: string): ReadableStream<Uint8Array>;
}

/** Two at once for the whole server: a copy holds a connection and a process. */
const AT_ONCE = 2;
const LONGEST_MS = 30 * 60_000;

/** A column option one host writes for itself; any other Postgres refuses the whole copy for it. */
const HOST_OPTION = /^(ALTER TABLE .* ALTER COLUMN .* SET \()(.*)(\);\r?\n)$/;
function portable(line: string): string {
  const [, before, options, after] = HOST_OPTION.exec(line) ?? [];
  if (!options?.includes('pg_attver=')) return line;
  const left = options.split(', ').filter((option) => !/^pg_attver=\d+$/.test(option));
  return left.length ? `${before}${left.join(', ')}${after}` : '';
}

/** Makes the copy readable by any Postgres. The rows go through untouched, byte for byte. */
export function portableCopy(): Transform {
  let partial = '';
  let rows = false;
  // Inside a row too long for one piece, already passed on in part.
  let within = false;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      // One character per byte: what is written back is what was read.
      const text = partial + chunk.toString('latin1');
      partial = '';
      let out = '';
      let at = 0;
      for (;;) {
        const end = text.indexOf('\n', at);
        if (end < 0) break;
        const line = text.slice(at, end + 1);
        at = end + 1;
        if (rows) {
          out += line;
          if (!within && /^\\\.\r?\n$/.test(line)) rows = false;
          within = false;
        } else {
          rows = /^COPY .* FROM stdin;\r?\n$/.test(line);
          out += portable(line);
        }
      }
      const rest = text.slice(at);
      if (rows && (within || rest.length > 3)) {
        out += rest;
        within ||= rest.length > 0;
      } else partial = rest;
      done(null, Buffer.from(out, 'latin1'));
    },
    flush(done) {
      done(null, Buffer.from(partial, 'latin1'));
    },
  });
}

/** The connection goes in the environment: arguments can be read by every process of the machine. */
export function connectionEnv(address: string): Record<string, string> {
  const url = new URL(address);
  const extra = (name: string, key: string) => {
    const value = url.searchParams.get(name);
    return value ? { [key]: value } : {};
  };
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGCONNECT_TIMEOUT: '15',
    ...extra('sslmode', 'PGSSLMODE'),
    ...extra('channel_binding', 'PGCHANNELBINDING'),
  };
}

export function databaseCopies(options: {
  /** PostgreSQL's `pg_dump`, at least as recent as the databases. */
  executable: string;
  onFailure?: (error: Error) => void;
}): DatabaseCopies & { full(): boolean } {
  let running = 0;
  return {
    full: () => running >= AT_ONCE,
    async check(address) {
      const client = new pg.Client({
        connectionString: address,
        connectionTimeoutMillis: 15_000,
      });
      // An idle drop is told by the query, never by a crash of the process.
      client.on('error', () => undefined);
      try {
        await client.connect();
        await client.query('select 1');
      } finally {
        await client.end().catch(() => undefined);
      }
    },
    open(address) {
      running += 1;
      const out = portableCopy();
      // Nothing of the server's own environment, which holds its secrets.
      const child = spawn(options.executable, ['--no-owner', '--no-privileges'], {
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          ...connectionEnv(address),
        } as NodeJS.ProcessEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      const tooLong = setTimeout(() => child.kill(), LONGEST_MS);
      let said = '';
      let over = false;
      const end = (error?: Error) => {
        if (over) return;
        over = true;
        running -= 1;
        clearTimeout(tooLong);
        if (!error) return void out.end();
        options.onFailure?.(error);
        out.destroy(error);
      };
      child.stderr.on('data', (chunk: Buffer) => (said = (said + chunk).slice(-300)));
      child.stdout.pipe(out, { end: false });
      child.on('error', (error) => end(error));
      child.on('close', (code) =>
        end(code === 0 ? undefined : new Error(`pg_dump ${code ?? 'stopped'}: ${said.trim()}`)),
      );
      // The person closed the download.
      out.on('close', () => child.kill());
      out.on('error', () => undefined);
      return Readable.toWeb(out) as ReadableStream<Uint8Array>;
    },
  };
}
