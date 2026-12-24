import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { connectionEnv, portableCopy } from './database-copy.ts';

const option = 'ALTER TABLE ONLY public.t ALTER COLUMN id SET (pg_attver=26878528);\n';
const copy = [
  'CREATE TABLE public.t (id integer, note text);\n',
  option,
  'ALTER TABLE ONLY public.t ALTER COLUMN note SET (n_distinct=5, pg_attver=1);\n',
  'COPY public.t (id, note) FROM stdin;\n',
  `1\tété 😀 ${'long '.repeat(50)}\n`,
  // The same words as a row of the person: kept.
  option,
  '\\.\n',
  option,
  '-- complete\n',
].join('');

describe('a copy any Postgres reads (030: C6)', () => {
  it("drops the host's own option from the orders, never from the rows, however it is cut", async () => {
    const wanted = copy
      .replace(option, '')
      .replace(', pg_attver=1', '')
      .replace(`\\.\n${option}`, '\\.\n');
    const bytes = Buffer.from(copy);
    for (const size of [1, 2, 3, 7, 64, bytes.length]) {
      const pieces = Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) =>
        bytes.subarray(i * size, (i + 1) * size),
      );
      const out: Buffer[] = [];
      for await (const piece of Readable.from(pieces).pipe(portableCopy())) out.push(piece);
      expect(Buffer.concat(out).toString(), `pieces of ${size}`).toBe(wanted);
    }
  });

  it('gives the connection by the environment, decoded', () => {
    expect(
      connectionEnv(
        'postgres://ana:p%40ss@db.example/shop?sslmode=require&channel_binding=require',
      ),
    ).toEqual({
      PGHOST: 'db.example',
      PGPORT: '5432',
      PGUSER: 'ana',
      PGPASSWORD: 'p@ss',
      PGDATABASE: 'shop',
      PGCONNECT_TIMEOUT: '15',
      PGSSLMODE: 'require',
      PGCHANNELBINDING: 'require',
    });
  });
});
