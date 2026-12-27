// The image's entry point: migrations, then the API, then the console. When one of the two stops,
// everything stops, and the host starts a clean container: never a console without its API.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API_PORT = '8787';
const API = `http://127.0.0.1:${API_PORT}`;
const withoutOwner = { ...process.env };
delete withoutOwner.DATABASE_OWNER_URL;
const { NODE_ENV, PORT, PONO_STAGE, PATH, HOME } = process.env;

function run(folder, args, env) {
  return spawn(process.execPath, args, { cwd: `${ROOT}/${folder}`, env, stdio: 'inherit' });
}
const ended = (child) =>
  new Promise((resolve) => {
    child.once('error', () => resolve(1));
    child.once('exit', (code) => resolve(code ?? 1));
  });

const migrated = await ended(
  run('apps/server', ['--import', 'tsx', 'src/migrate.ts'], process.env),
);
if (migrated !== 0) process.exit(migrated);

// The server never holds the owner's address; the console holds no secret at all.
const children = [
  run('apps/server', ['--import', 'tsx', 'src/main.ts'], { ...withoutOwner, PORT: API_PORT }),
];
let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  await Promise.race([
    Promise.all(children.map((c) => (c.exitCode === null && !c.signalCode ? ended(c) : null))),
    new Promise((resolve) => setTimeout(resolve, 8000)),
  ]);
  process.exit(code);
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void stop(0));
void ended(children[0]).then((code) => stop(code || 1));

for (let tries = 0; tries < 120 && !stopping; tries += 1) {
  if (
    await fetch(`${API}/health`).then(
      (r) => r.ok,
      () => false,
    )
  )
    break;
  await new Promise((resolve) => setTimeout(resolve, 500));
}
if (!stopping) {
  const web = run('apps/web', ['scripts/serve.mjs'], {
    PATH,
    HOME,
    NODE_ENV,
    PONO_STAGE,
    PORT: PORT ?? '3000',
    PONO_API_URL: API,
  });
  children.push(web);
  void ended(web).then((code) => stop(code || 1));
}
