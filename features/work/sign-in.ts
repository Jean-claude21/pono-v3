import { AppError } from '@pono/platform';
import type { AgentSignIn, SandboxHost } from './ports.ts';

/**
 * The person signs in to their agent inside the project's sandbox (spec 063): Pono starts the
 * agent's own command there, hands over the link it prints and passes the one-time code back.
 * The credential is created in the sandbox and stays there: nothing here reads or returns it.
 */

export interface SignInState {
  signedIn: boolean;
  /** When the sign-in ends, if the agent says so. */
  endsAt: Date | null;
}

const DIR = '~/.pono/sign-in';
/** An abandoned sign-in stops by itself. */
const WAIT_SECONDS = 600;
/** What a one-time code may hold: checked before it is written in a command. */
const CODE = /^[A-Za-z0-9_\-.~#=+/]{8,1024}$/;

/** Only the agent's own variables: neither the host's nor Pono's reach the command. */
const clean = 'env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8';

/** The agent's program, or a line saying it is missing. */
const program = (signIn: AgentSignIn) =>
  `p=$(ls ${signIn.program} 2>/dev/null | head -1); [ -n "$p" ] || { echo no-program; exit 0; }`;

/** Ends an earlier attempt: its process group, then its folder. */
const clear = `[ -f ${DIR}/pid ] && kill -- -"$(cat ${DIR}/pid)" 2>/dev/null; rm -rf ${DIR}`;

export function startCommand(signIn: AgentSignIn): string {
  return [
    program(signIn),
    clear,
    `umask 077; mkdir -p ${DIR}; mkfifo ${DIR}/code`,
    // The fifo is held open so that the command waits for the code instead of reading an end.
    `setsid sh -c 'echo $$ > ${DIR}/pid; exec 3<>${DIR}/code; ${clean} timeout ${WAIT_SECONDS} "$0" ${signIn.start.join(' ')} <&3 >${DIR}/out 2>&1; echo $? > ${DIR}/exit' "$p" >/dev/null 2>&1 &`,
    `for i in $(seq 40); do grep -q 'https://' ${DIR}/out 2>/dev/null && break; [ -f ${DIR}/exit ] && break; sleep 0.5; done`,
    `cat ${DIR}/out 2>/dev/null`,
  ].join('\n');
}

/** The link the person opens: only at the provider's own addresses. */
export function linkIn(output: string, hosts: readonly string[]): string | null {
  for (const found of output.match(/https:\/\/[^\s"'<>]+/g) ?? []) {
    const url = URL.canParse(found) ? new URL(found) : null;
    if (url && hosts.includes(url.hostname)) return url.toString();
  }
  return null;
}

export async function beginSignIn(
  host: SandboxHost,
  externalId: string,
  signIn: AgentSignIn,
): Promise<{ url: string }> {
  const answer = await host.run(externalId, startCommand(signIn), 60_000);
  if (answer.stdout.includes('no-program')) throw new AppError('agent_unavailable', 409);
  const url = linkIn(answer.stdout, signIn.linkHosts);
  if (!url) throw new AppError('sign_in_failed', 502);
  return { url };
}

/** Passes the code to the waiting command and says how it ended. The code is kept nowhere. */
export async function finishSignIn(
  host: SandboxHost,
  externalId: string,
  signIn: AgentSignIn,
  code: string,
): Promise<SignInState> {
  const given = code.trim();
  if (!CODE.test(given)) throw new AppError('sign_in_code_invalid', 400);
  const answer = await host.run(
    externalId,
    [
      `[ -p ${DIR}/code ] && [ ! -f ${DIR}/exit ] || { echo no-attempt; exit 0; }`,
      `printf '%s\\n' '${given}' > ${DIR}/code`,
      `for i in $(seq 60); do [ -f ${DIR}/exit ] && break; sleep 0.5; done`,
      `[ -f ${DIR}/exit ] && echo "ended $(cat ${DIR}/exit)" || echo waiting`,
      clear,
    ].join('\n'),
    60_000,
  );
  // The command's own words stay in the sandbox: they could quote the code.
  if (answer.stdout.includes('no-attempt')) throw new AppError('sign_in_expired', 409);
  const state = await signInState(host, externalId, signIn);
  if (!state.signedIn) throw new AppError('sign_in_refused', 409);
  return state;
}

export async function signInState(
  host: SandboxHost,
  externalId: string,
  signIn: AgentSignIn,
): Promise<SignInState> {
  const answer = await host.run(
    externalId,
    `${program(signIn)}\n${clean} "$p" ${signIn.status.join(' ')} 2>/dev/null`,
    30_000,
  );
  return signIn.readStatus(answer.stdout);
}

export async function signOut(
  host: SandboxHost,
  externalId: string,
  signIn: AgentSignIn,
): Promise<void> {
  await host.run(
    externalId,
    `${clear}\n${program(signIn)}\n${clean} "$p" ${signIn.end.join(' ')} >/dev/null 2>&1; true`,
    30_000,
  );
  if ((await signInState(host, externalId, signIn)).signedIn)
    throw new AppError('sign_out_failed', 502);
}
