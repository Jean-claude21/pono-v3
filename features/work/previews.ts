import { envCheckCommand, envFile, envMismatches } from '@pono/secrets';
import { pageUrl, PREVIEW_PORT, stepText, type Journey } from './domain.ts';
import { headSaid, readOnPage, shareShots } from './domain-journeys.ts';
import type { Camera, CameraStep, PageHead, SandboxHost } from './ports.ts';
import type { Capture } from './works.ts';

/** The application's secrets (spec 021), and the branch's database, as sh files in the sandbox. */
export const APP_ENV_FILE = '~/pono/app.env';
export const BRANCH_ENV_FILE = '~/pono/branch.env';
/** What opens the preview's own figures, new at each start and of no use elsewhere (spec 076). */
export const FIGURES_PASS_FILE = '~/pono/figures.pass';

/**
 * Writes one variables file (mode 600), single-quoted, then loads it in the sandbox and checks each
 * value arrived whole (evolutions-v3, T3). Returns the names that did not; the values never come
 * back from the sandbox, only their lengths.
 */
export async function writeEnvFile(
  host: SandboxHost,
  externalId: string,
  file: string,
  variables: Record<string, string>,
): Promise<{ ok: boolean; mismatches: string[] }> {
  const content = Buffer.from(envFile(variables)).toString('base64');
  const result = await host.run(
    externalId,
    `mkdir -p ~/pono && (umask 077 && echo ${content} | base64 -d > ${file}) && chmod 600 ${file} && ${envCheckCommand(file, Object.keys(variables))}`,
    30_000,
  );
  if (!result.stdout.includes('app-env-ok'))
    return { ok: false, mismatches: Object.keys(variables) };
  const mismatches = envMismatches(result.stdout, variables);
  return { ok: mismatches.length === 0, mismatches };
}

/**
 * The application of a work, live in the sandbox (spec 010, proof P10): started on the preview
 * port from the work folder, again after each commit, then photographed.
 */
export const PREVIEW_SH = `#!/bin/sh
# Pono preview: the work folder's application on port ${PREVIEW_PORT}, started again at each call.
DIR="$1"
# One start at a time: two overlapping starts (look, share_progress) left an orphan on the port.
if command -v flock >/dev/null 2>&1; then exec 9>~/pono/preview.lock; flock -w 60 9; fi
# Every application started before, then whatever still holds the port (spec 021).
[ -f ~/pono/preview.pid ] && echo "$(cat ~/pono/preview.pid)" >> ~/pono/preview.pids
if [ -f ~/pono/preview.pids ]; then
  while read -r p; do [ -n "$p" ] && kill -- -"$p" 2>/dev/null; done < ~/pono/preview.pids
  : > ~/pono/preview.pids
fi
holders() {
  if command -v lsof >/dev/null 2>&1; then lsof -t -iTCP:${PREVIEW_PORT} -sTCP:LISTEN 2>/dev/null
  elif command -v ss >/dev/null 2>&1; then ss -ltnpH "sport = :${PREVIEW_PORT}" 2>/dev/null | sed -n 's/.*pid=\\([0-9]*\\).*/\\1/p'
  fi
}
# Only the process on the port, never its group: an agent's own server shares the agent's group.
for p in $(holders); do kill "$p" 2>/dev/null; done
for i in 1 2 3 4 5 6 7 8 9 10; do [ -z "$(holders)" ] && break; sleep 0.3; done
# The application's variables (spec 021): the branch's database, then the secrets.
[ -f ~/pono/branch.env ] && . ~/pono/branch.env
[ -f ~/pono/app.env ] && . ~/pono/app.env
# The preview tells its figures to Pono alone.
PONO_FIGURES_TOKEN=$(node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))")
export PONO_FIGURES_TOKEN
(umask 077 && printf %s "$PONO_FIGURES_TOKEN" > ${FIGURES_PASS_FILE})
cd "$DIR" || exit 1
if [ -f package.json ] && node -e "process.exit(require('./package.json').scripts && require('./package.json').scripts.start ? 0 : 1)"; then
  [ -d node_modules ] || npm install --no-audit --no-fund > ~/pono/preview-install.log 2>&1
  # A server the agent left running locks the folder for a second one (Vite): this one goes on.
  rm -rf node_modules/.vite/lock
  PORT=${PREVIEW_PORT} setsid npm start > ~/pono/preview.log 2>&1 9>&- &
else
  setsid node ~/pono/static.cjs "$DIR" ${PREVIEW_PORT} > ~/pono/preview.log 2>&1 9>&- &
fi
echo $! > ~/pono/preview.pid
echo $! >> ~/pono/preview.pids
`;

/** A folder of plain files, served as they are (for projects without « npm start »). */
export const STATIC_CJS = `'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const [root, port] = [path.resolve(process.argv[2]), Number(process.argv[3])];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(port);
`;

/** Installs the preview scripts next to the bridge (written once per sandbox). */
export function previewInstall(): string {
  return [
    `echo ${Buffer.from(PREVIEW_SH).toString('base64')} | base64 -d > ~/pono/preview.sh`,
    `echo ${Buffer.from(STATIC_CJS).toString('base64')} | base64 -d > ~/pono/static.cjs`,
    'chmod +x ~/pono/preview.sh',
  ].join(' && ');
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Starts the application again from the work folder and photographs it. `null` when it does not
 * answer, or when no camera is configured.
 */
export async function photograph(
  deps: { host: SandboxHost; camera?: Camera | undefined },
  input: { externalId: string; dir: string; path?: string; width?: number; language?: 'fr' | 'en' },
): Promise<{ bytes: Buffer; mime: string; head?: PageHead | null; status: number } | null> {
  if (!deps.camera) return null;
  const preview = await startPreview(deps, input);
  if (!preview) return null;
  const shot = await deps.camera.capture(
    input.path && input.path !== '/' ? pageUrl(preview.url, input.path) : preview.url,
    {
      ...(input.width ? { width: input.width } : {}),
      ...(input.language ? { language: input.language } : {}),
    },
  );
  return shot ? { ...shot, status: preview.status } : null;
}

/**
 * The verifier's journeys played on the preview (spec 024c): each capture labelled with its
 * journey and step, a failed step said in its label. Empty without a camera that plays journeys.
 */
export async function playJourneys(
  deps: { host: SandboxHost; camera?: Camera | undefined },
  input: {
    externalId: string;
    dir: string;
    journeys: readonly Journey[];
    max: number;
    language?: 'fr' | 'en';
  },
): Promise<Capture[]> {
  const camera = deps.camera;
  if (!camera?.journey || !input.journeys.length) return [];
  const preview = await startPreview(deps, input);
  if (!preview) return [];
  // All are played, then the captures are shared: the last journeys count as much as the first.
  const all: { capture: Capture; failed: boolean; wanted: boolean }[][] = [];
  for (const journey of input.journeys) {
    const steps: CameraStep[] = journey.steps.map((step) =>
      'goto' in step ? { goto: pageUrl(preview.url, step.goto) } : step,
    );
    // A journey starts on the home page unless its first step opens another.
    if (!('goto' in journey.steps[0]!)) steps.unshift({ goto: preview.url });
    const offset = steps.length - journey.steps.length;
    const played = await camera.journey(steps, {
      max: steps.length,
      phone: journey.device === 'phone',
      ...(input.language ? { language: input.language } : {}),
    });
    let before = -1;
    all.push(
      played.shots.map((shot, n) => {
        const index = shot.step - offset;
        const step = journey.steps[Math.max(0, index)]!;
        const failed = played.failed?.step === shot.step ? played.failed : null;
        const read = failed ? '' : readOnPage(journey.steps, before, index);
        before = index;
        return {
          failed: Boolean(failed),
          wanted: 'shot' in step || n === played.shots.length - 1,
          capture: {
            label: failed
              ? `journey « ${journey.name} »${journey.device === 'phone' ? ' on phone' : ''}, failed at step ${index + 1} (${stepText(step)}): ${failed.reason}`
              : `journey « ${journey.name} », after step ${index + 1} (${stepText(step)}) on ${journey.device ?? 'desktop'}${read}${headSaid(shot.head)}`,
            data: shot.bytes.toString('base64'),
            mimeType: shot.mime,
            source: {
              kind: 'journey',
              name: journey.name,
              step: Math.max(0, index) + 1,
              failed: Boolean(failed),
            },
          },
        };
      }),
    );
  }
  return shareShots(all, input.max).flatMap((kept, j) => kept.map((i) => all[j]![i]!.capture));
}

/** Starts the application again from the work folder; its link, or null when it does not answer. */
export async function startPreview(
  deps: { host: SandboxHost },
  input: { externalId: string; dir: string },
): Promise<{ url: string; status: number } | null> {
  // The scripts are written before each start: a sandbox made before 010 has none.
  const installed = await deps.host.run(
    input.externalId,
    `${previewInstall()} && echo preview-ready`,
    60_000,
  );
  if (!installed.stdout.includes('preview-ready')) return null;
  await deps.host.start(
    input.externalId,
    `sh ~/pono/preview.sh ${input.dir}`,
    `pono-preview-${Date.now().toString(36)}`,
  );
  let status = 0;
  for (let i = 0; i < 40; i += 1) {
    const probe = await deps.host.run(
      input.externalId,
      `curl -s -o /dev/null -m 3 -w '%{http_code}' http://127.0.0.1:${PREVIEW_PORT}/ || true`,
      20_000,
    );
    status = Number(probe.stdout.trim()) || 0;
    if (status >= 200 && status < 500) break;
    await pause(750);
  }
  if (!(status >= 200 && status < 500)) return null;
  const link = await deps.host.previewLink(input.externalId, PREVIEW_PORT, 600);
  return { url: link.url, status };
}

/** What the application said when it did not start: its last lines, for the agent (spec 062). */
export async function previewLog(
  deps: { host: SandboxHost },
  externalId: string,
): Promise<string | null> {
  const read = await deps.host
    .run(externalId, 'tail -n 15 ~/pono/preview.log 2>/dev/null | cut -c1-300 || true', 20_000)
    .catch(() => null);
  return read?.stdout.trim() || null;
}
