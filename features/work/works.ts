import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentStatuses, isUsable, learnEnds, recordQuota } from '@pono/keys';
import {
  AGENT_NOTE,
  PLAN_FILES,
  planFiles,
  readPlan,
  readYaml,
  planLine,
  type PlanFiles,
} from '@pono/plan';
import { effectiveMethod, readMethod } from '@pono/methods';
import { skillFiles } from '@pono/skills';
import { readyFeatureFiles, readyFeaturesNote } from '@pono/starters';
import {
  CREDITS_FILE,
  creditLine,
  findImages,
  generateImage,
  imagePath,
  imagesNote,
  needsVisibleCredit,
  recordImageUse,
  takeImage,
  withCredit,
  type AgentScope,
  type Taken,
} from '@pono/images';
import {
  IMAGE_SOURCES,
  type CaptureSource,
  correctionsOf,
  INCLUDED_AGENT,
  isIncluded,
  type CodingAgent,
  type CriterionVerdict,
  type ImageSource,
} from '@pono/contracts';
import { findProject, type Project } from '@pono/projects';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { agentAccess, mayWork, signedInAgents, signInHosts } from './agent-access.ts';
import { openSandbox, previewSandbox, sandboxOf, type WorkDeps } from './application.ts';
import { closeAllowance, includes, trialLeft } from './included.ts';
import {
  afterRefusal,
  afterSilence,
  agentEnvironment,
  BRIDGE_PACKAGES,
  BRIDGE_PORT,
  decidePermission,
  feedItem,
  instructions,
  LIVE_STATES,
  networkAllowList,
  PACKAGE_REGISTRIES,
  PREVIEW_PORT,
  NewWork,
  permissionAnswer,
  ReplayGuard,
  summaryOf,
  workDir,
  type FeedItem,
  type ModelRefusal,
  type VerdictReading,
  type WorkState,
  specFilesNote,
  criteriaIn,
  taskCount,
  checkJourneys,
  mendJourneys,
  brokenNote,
  journeysNote,
  languageOf,
  journeysPath,
  JOURNEY_SHOTS_MAX,
} from './domain.ts';
import type { AgentRuntime, BridgeEntry, BridgeLink } from './ports.ts';
import { BRANCH_PATTERN, nextBranch, prTitle, type Refusal } from './git.ts';
import {
  STAGING,
  dropUnfinished,
  filesAt,
  namesIn,
  pathsAt,
  pushChecked,
  refreshMirror,
  saveUnfinished,
  sendCode,
  takeBack,
} from './changes.ts';
import { developmentSecrets, requestSecret, secretsNote, secretValues } from '@pono/secrets';
import {
  APP_ENV_FILE,
  BRANCH_ENV_FILE,
  photograph,
  playJourneys,
  previewLog,
  startPreview,
  writeEnvFile,
} from './previews.ts';
import { headSaid } from './domain-journeys.ts';
import { readChanges, readChecks, readFigures, readTests, type ChecksState } from './evidence.ts';
import {
  isPagePath,
  LOOK_NOTE,
  PHONE_WIDTH,
  readVerdict,
  changedPages,
  readReview,
  reviewerPrompt,
  reviewNext,
  SHARE_PROGRESS_NOTE,
  verifierPrompt,
  SKILLS_ROOT,
  skillsNote,
  outsideNote,
  clearSkillsCommand,
  filesOfSkills,
  type AgentSkill,
  type SkillFile,
} from './domain.ts';

interface Person {
  id: string;
  login: string;
}

export interface Work {
  id: string;
  projectSlug: string;
  agent: CodingAgent;
  request: string;
  state: WorkState;
  failure: string | null;
  stopReason: string | null;
  summary: string | null;
  resetsAt: Date | null;
  createdAt: Date;
  endedAt: Date | null;
  branch: string | null;
  delivery: Delivered | null;
  specId: string | null;
}

/** What became of a work's commits (spec 008). */
export type Delivered =
  | { state: 'delivering' }
  | { state: 'nothing' }
  | { state: 'failed'; reason: string }
  | { state: 'refused'; refusals: Refusal[] }
  | {
      state: 'pushed';
      sha: string;
      prNumber: number;
      prUrl: string;
      commits: number;
      /** What Pono checked itself (spec 010). */
      facts?: {
        files: number;
        insertions: number;
        deletions: number;
        preview: number | null;
        tasks?: { done: number; total: number };
      };
      /** The criteria the agent wrote in its spec.md (spec 062). */
      criteria?: string[];
    };

export interface WorkItem {
  seq: number;
  at: Date;
  item: FeedItem;
}

interface WorkRow {
  id: string;
  slug: string;
  agent: CodingAgent;
  request: string;
  state: WorkState;
  failure: string | null;
  stop_reason: string | null;
  summary: string | null;
  resets_at: Date | null;
  created_at: Date;
  ended_at: Date | null;
  branch: string | null;
  delivery: Delivered | null;
  spec_id: string | null;
}

const WORK_COLUMNS = `w.id, p.slug, w.agent, w.request, w.state, w.failure, w.stop_reason, w.summary,
  w.resets_at, w.created_at, w.ended_at, w.branch, w.delivery, w.spec_id`;

const toWork = (row: WorkRow): Work => ({
  id: row.id,
  projectSlug: row.slug,
  agent: row.agent,
  request: row.request,
  state: row.state,
  failure: row.failure,
  stopReason: row.stop_reason,
  summary: row.summary,
  resetsAt: row.resets_at,
  createdAt: row.created_at,
  endedAt: row.ended_at,
  branch: row.branch,
  delivery: row.delivery,
  specId: row.spec_id,
});

const BRIDGE_SOURCE = readFileSync(join(import.meta.dirname, 'bridge.cjs'));
/** The bridge this server drives; a sandbox opened before an update still runs an older one. */
export const BRIDGE_VERSION = createHash('sha256').update(BRIDGE_SOURCE).digest('hex');
const bridgeContext = (projectId: string) => `bridge:${projectId}`;
const sleep = (deps: WorkDeps) =>
  deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

// ── Live sessions, in this process only ────────────────────────────────────────────────────────

type Listener = (event: { item?: WorkItem; work?: Work; capture?: string }) => void;

/** How long, and how many letters, the agent's words are held before they are written. */
const WORDS_MS = 500;
const WORDS_MAX = 2000;

/** One work being driven: its link to the bridge, its pending requests and its listeners. */
/** A page photographed for a separate session: its label (path and device) and the image. */
export interface Capture {
  label: string;
  data: string;
  mimeType: string;
  /** What it shows, for the person (spec 038c); the label is for the verifier. */
  source?: CaptureSource;
}

/** What a session that builds nothing answers to: it delivers nothing, its answer goes there. */
interface Duty {
  /** A verification (spec 018): its answer is the verdict. */
  verify?: { specId: string; criteria: number; captures?: Capture[] };
  /** One check of a spec (spec 050). */
  step?: { specId: string; step: string };
  /** A blind judge of the bench (spec 024). */
  judge?: { specId: string };
  /** A review (spec 019). */
  review?: { specId: string; propose: boolean };
  /** A sentence of the person to read (spec 073); `reads`: the only server it may read. */
  ask?: { ref: string; reads?: string };
}

class Session {
  link: BridgeLink | null = null;
  guard: ReplayGuard;
  items: FeedItem[] = [];
  pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  listeners = new Set<Listener>();
  nextId = Date.now();
  promptId: number | null = null;
  refusal: ModelRefusal | null = null;
  /** The rule's last refusal, until the agent's turn ends. */
  ruleRefused: { title: string; rule: string } | null = null;
  /** The agent went on by itself after that refusal. */
  private wentOn = false;
  /** The person asked to stop: a cancelled turn is not picked up again. */
  personStopped = false;
  continuations = 0;
  /** Pono interrupted a turn that had gone silent. */
  private wentSilent = false;
  private silence: NodeJS.Timeout | undefined;
  ending = false;
  closed = false;
  /** Lines are handled one at a time, in order: the end never overtakes the last message. */
  private chain: Promise<void> = Promise.resolve();

  constructor(
    readonly deps: WorkDeps,
    readonly work: {
      id: string;
      accountId: string;
      projectId: string;
      slug: string;
      agent: CodingAgent;
      /** The sandbox at the host, for the previews (spec 010). */
      externalId?: string | null;
      /** The language of the request: the application is photographed in it (spec 060). */
      language?: 'fr' | 'en';
    } & Duty,
    readonly runtime: AgentRuntime,
    readonly bridge: { url: string; key: string },
    since: number,
  ) {
    this.guard = new ReplayGuard(since);
  }

  request(method: string, params: unknown): Promise<unknown> {
    const id = this.nextId++;
    if (method === 'session/prompt') {
      this.promptId = id;
      this.watch();
    }
    const done = new Promise<unknown>((resolve, reject) =>
      this.pending.set(id, { resolve, reject }),
    );
    // An answer may come before the caller waits for it: a refusal is never left unhandled.
    done.catch(() => undefined);
    this.link?.send({ type: 'rpc', msg: { jsonrpc: '2.0', id, method, params } });
    return done;
  }

  /**
   * Counts the silence again from now. A command that never ends (a server started in the
   * foreground) leaves the agent waiting, then its sandbox falls asleep and the work never ends:
   * its turn is interrupted, it is told why, and it goes on.
   */
  watch() {
    clearTimeout(this.silence);
    if (this.closed) return;
    this.silence = setTimeout(() => void this.interrupt(), this.deps.silenceMs ?? SILENCE_MS);
  }

  private async interrupt() {
    if (this.closed) return;
    this.wentSilent = true;
    const sessionId = await this.sessionId().catch(() => null);
    if (sessionId) this.notify('session/cancel', { sessionId });
    this.silence = setTimeout(
      () => void this.finish('failed', { failure: 'agent_silent' }),
      sessionId ? Math.min(CANCEL_MS, this.deps.silenceMs ?? CANCEL_MS) : 0,
    );
  }

  private async sessionId(): Promise<string | null> {
    return withSystem(this.deps.db, async (c) => {
      const found = await c.query<{ session_id: string | null }>(
        'select session_id from works where id = $1',
        [this.work.id],
      );
      return found.rows[0]?.session_id ?? null;
    });
  }

  notify(method: string, params: unknown) {
    this.link?.send({ type: 'rpc', msg: { jsonrpc: '2.0', method, params } });
  }

  async connect(): Promise<void> {
    this.link = await this.deps.bridge.connect({
      url: this.bridge.url,
      key: this.bridge.key,
      since: this.guard.lastSeq,
      onEntry: (entry) => {
        this.chain = this.chain
          .then(() => this.onEntry(entry))
          .catch((error) => this.deps.onFailure?.('work_event', error));
      },
      onClose: () => void this.reconnect(),
    });
  }

  /** An unexpected drop: try again for 30 s from the last number seen, then give up. */
  async reconnect() {
    if (this.closed) return;
    this.link = null;
    this.emit({
      item: { seq: this.guard.lastSeq, at: new Date(), item: { kind: 'link', state: 'down' } },
    });
    for (let i = 0; i < 6 && !this.closed; i += 1) {
      await sleep(this.deps)(5000);
      try {
        await this.connect();
        this.emit({
          item: { seq: this.guard.lastSeq, at: new Date(), item: { kind: 'link', state: 'up' } },
        });
        return;
      } catch {
        // tried again below
      }
    }
    if (!this.closed) await this.finish('interrupted', { failure: 'sandbox_unreachable' });
  }

  /** The agent's words not yet written: it sends them a few letters at a time. */
  private words: { seq: number; at: Date; kind: 'message' | 'thought'; text: string } | null = null;
  private wordsTimer: NodeJS.Timeout | undefined;

  /**
   * Holds the agent's words for a moment: one line for many, so that writing them never delays the
   * answer to a command it asks for. What Pono loses by stopping here is replayed by the bridge.
   */
  private hold(seq: number, item: { kind: 'message' | 'thought'; text: string }) {
    if (this.words) this.words = { ...this.words, seq, text: this.words.text + item.text };
    else this.words = { seq, at: new Date(), kind: item.kind, text: item.text };
    this.wordsTimer ??= setTimeout(() => {
      this.chain = this.chain
        .then(() => this.keepWords())
        .catch((error) => this.deps.onFailure?.('work_event', error));
    }, WORDS_MS);
  }

  private async keepWords() {
    clearTimeout(this.wordsTimer);
    this.wordsTimer = undefined;
    const words = this.words;
    this.words = null;
    if (words) await this.keep(words.seq, { kind: words.kind, text: words.text }, words.at);
  }

  async onEntry(entry: BridgeEntry) {
    if (!this.guard.accept(entry.seq)) return; // replay ignored
    if (!this.wentSilent) this.watch();
    const item = feedItem(entry);
    if (
      item?.kind === 'message' ||
      item?.kind === 'step' ||
      (item?.kind === 'tool' && item.status === 'pending')
    )
      this.wentOn = true;
    if (item?.kind === 'message' || item?.kind === 'thought') {
      if (this.words && (this.words.kind !== item.kind || this.words.text.length >= WORDS_MAX))
        await this.keepWords();
      this.items.push(item);
      this.hold(entry.seq, item);
      return;
    }
    await this.keepWords();
    // Protocol noise is not written: after a resume it is replayed from the last line kept, which
    // is what brings back the final answer if it came while Pono was away.
    if (item) {
      this.items.push(item);
      await this.keep(entry.seq, item);
      // A commit or a shared step: the application is photographed, without holding the agent.
      if (item.kind === 'step') void this.captureLater(item.key);
    }
    if (entry.type === 'exit' && !this.ending) {
      await this.finish('interrupted', { failure: 'agent_exited' });
      return;
    }
    if (entry.type !== 'out') return;
    const msg = entry.msg as {
      id?: number | string;
      method?: string;
      params?: { toolCall?: unknown; options?: { optionId: string; kind: string }[] };
      result?: unknown;
      error?: { code?: number; message?: string };
    };
    if (msg.id !== undefined && !msg.method) {
      const waiting = this.pending.get(Number(msg.id));
      if (waiting) {
        this.pending.delete(Number(msg.id));
        if (msg.error) waiting.reject(new Error(String(msg.error.message ?? 'agent error')));
        else waiting.resolve(msg.result);
      }
      if (Number(msg.id) === this.promptId && !this.pending.has(Number(msg.id))) {
        // Signed in in the sandbox (063): no relay saw the provider's answer, the agent tells it.
        if (msg.error)
          this.refusal ??= this.runtime.included?.isSpent(msg.error)
            ? { kind: 'trial' }
            : (this.runtime.signIn?.readRefusal(msg.error) ??
              // The protocol's own « sign-in required », whatever the agent (076).
              (msg.error.code === AUTH_REQUIRED ? { kind: 'token' } : null));
        await this.promptEnded(msg.error ? null : (msg.result as { stopReason?: string }));
      }
      return;
    }
    if (msg.method === 'session/update') {
      const update = (msg.params as { update?: unknown } | undefined)?.update;
      for (const quota of this.runtime.signIn?.readUsage(update) ?? [])
        void recordQuota(this.deps.db, this.work.accountId, this.work.agent, quota).catch(
          () => undefined,
        );
    }
    if (msg.method && msg.id !== undefined) {
      // A request from the agent to Pono (the client side of ACP), answered once.
      if (!this.guard.firstAnswer(msg.id, msg.method)) return;
      if (msg.method === 'session/request_permission') {
        const decision = decidePermission(msg.params?.toolCall);
        const title = String(
          (msg.params?.toolCall as { title?: string } | undefined)?.title ?? '',
        ).slice(0, 300);
        if (decision.decision === 'refused') {
          this.ruleRefused = { title, rule: decision.rule };
          this.wentOn = false;
        }
        await this.keep(entry.seq, {
          kind: 'policy',
          title,
          decision: decision.decision,
          rule: decision.decision === 'refused' ? decision.rule : null,
        });
        this.link?.send({
          type: 'rpc',
          msg: {
            jsonrpc: '2.0',
            id: msg.id,
            result: permissionAnswer(decision, msg.params?.options ?? []),
          },
        });
      } else {
        this.link?.send({
          type: 'rpc',
          msg: { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'not supported' } },
        });
      }
    }
  }

  /** Captures are taken one at a time per work, after the step they show is kept. */
  private shots: Promise<void> = Promise.resolve();
  captureLater(key: string): Promise<void> {
    const externalId = this.work.externalId;
    if (!this.deps.camera || !externalId) return Promise.resolve();
    this.shots = this.shots
      .then(async () => {
        const take = () =>
          photograph(this.deps, {
            externalId,
            dir: workDir(this.deps.host.base.home, this.work.slug),
            ...(this.work.language ? { language: this.work.language } : {}),
          });
        // Right after a commit the application may still be starting again: asked once more (076).
        let shot = await take();
        if (!shot) {
          await new Promise((resolve) => setTimeout(resolve, this.deps.retakeMs ?? RETAKE_MS));
          shot = await take();
        }
        if (!shot) return;
        await withSystem(this.deps.db, (c) =>
          c.query(
            `insert into captures (work_id, account_id, key, mime, bytes) values ($1, $2, $3, $4, $5)
             on conflict (work_id, key) do nothing`,
            [this.work.id, this.work.accountId, key, shot.mime, shot.bytes],
          ),
        );
        this.emit({ capture: key });
      })
      .catch((error) => this.deps.onFailure?.('capture_failed', error));
    return this.shots;
  }

  async keep(seq: number, item: FeedItem, at = new Date()) {
    await withSystem(this.deps.db, async (c) => {
      await c.query(
        `insert into work_events (work_id, account_id, seq, at, item) values ($1, $2, $3, $4, $5)
         on conflict (work_id, seq) do nothing`,
        [this.work.id, this.work.accountId, seq, at, JSON.stringify(item)],
      );
      await c.query('update works set last_seq = greatest(last_seq, $2) where id = $1', [
        this.work.id,
        seq,
      ]);
    });
    this.emit({ item: { seq, at, item } });
  }

  async promptEnded(result: { stopReason?: string } | null) {
    const stopReason = result?.stopReason ?? null;
    const refused = this.ruleRefused;
    this.ruleRefused = null;
    const silent = this.wentSilent;
    this.wentSilent = false;
    // Some agents end their turn when a command is refused (Codex offers only « no, and tell me
    // what to do differently »): Pono tells it and the work goes on, at most three times. Others say
    // that they are done, right after the refusal and with nothing finished (OpenCode, 076).
    const cutShort =
      stopReason === 'cancelled' || (stopReason === 'end_turn' && !!refused && !this.wentOn);
    if (
      cutShort &&
      (refused || silent) &&
      !this.personStopped &&
      !this.refusal &&
      this.continuations < MAX_CONTINUATIONS
    ) {
      this.continuations += 1;
      const sessionId = await this.sessionId();
      if (sessionId) {
        void this.request('session/prompt', {
          sessionId,
          prompt: [
            {
              type: 'text',
              text: refused ? afterRefusal(refused.title, refused.rule) : afterSilence(),
            },
          ],
        }).catch(() => undefined);
        await withSystem(this.deps.db, (c) =>
          c.query('update works set prompt_rpc_id = $2 where id = $1', [
            this.work.id,
            this.promptId,
          ]),
        );
        return;
      }
    }
    if (this.refusal?.kind === 'quota') {
      await this.finish('waiting_quota', { stopReason, resetsAt: this.refusal.resetsAt });
    } else if (this.refusal?.kind === 'token') {
      await this.finish('failed', { stopReason, failure: 'agent_token_rejected' });
    } else if (this.refusal?.kind === 'trial') {
      await this.finish('failed', { stopReason, failure: 'trial_spent' });
    } else if (!result) {
      await this.finish('failed', { failure: 'agent_error' });
    } else if (silent && !this.personStopped && stopReason === 'cancelled') {
      await this.finish('failed', { stopReason, failure: 'agent_silent' });
    } else if (stopReason === 'cancelled') {
      await this.finish('stopped', { stopReason });
    } else {
      await this.finish('done', { stopReason });
    }
  }

  async finish(
    state: WorkState,
    detail: { stopReason?: string | null; failure?: string; resetsAt?: Date | null },
  ) {
    if (this.closed) return;
    this.closed = true;
    this.ending = true;
    clearTimeout(this.silence);
    await this.keepWords().catch((error) => this.deps.onFailure?.('work_event', error));
    const summary = summaryOf(this.items) || null;
    // The agent's commits go back to the repository before the work is said to be over.
    // An agent that died leaves its sandbox, and its commits, in place: they are taken back too.
    if (
      !(
        this.work.verify ||
        this.work.review ||
        this.work.step ||
        this.work.judge ||
        this.work.ask
      ) &&
      (DELIVERED_STATES.includes(state) ||
        detail.failure === 'agent_exited' ||
        detail.failure === 'agent_silent' ||
        detail.failure === 'trial_spent')
    ) {
      await deliver(
        this.deps,
        this.work.id,
        summary,
        (work) => this.emit({ work }),
        // Cut in the middle by a limit or the end of the trial: its files are saved for who goes on.
        state === 'waiting_quota' || detail.failure === 'trial_spent',
      ).catch((error) => this.deps.onFailure?.('delivery_failed', error));
    }
    // Before the next session of the spec opens it again (spec 064).
    if (this.runtime.included) await this.closeTrial();
    const row = await withSystem(this.deps.db, async (c) => {
      const updated = await c.query<{ request: string }>(
        `update works set state = $2, stop_reason = $3, failure = $4, resets_at = $5, summary = $6,
           ended_at = now() where id = $1 and state in ('starting', 'running') returning request`,
        [
          this.work.id,
          state,
          detail.stopReason ?? null,
          detail.failure ?? null,
          detail.resetsAt ?? null,
          summary,
        ],
      );
      if (updated.rowCount) {
        await recordJournal(c, {
          accountId: this.work.accountId,
          actor: 'pono',
          kind: `work.${state}`,
          subject: this.work.slug,
          data: { work: this.work.id, ...(detail.failure ? { code: detail.failure } : {}) },
        });
      }
      return updated.rows[0];
    });
    try {
      this.link?.send({ type: 'stop' });
    } catch {
      // the link is already gone: the bridge stops the agent with the sandbox
    }
    this.link?.close();
    for (const waiting of this.pending.values()) waiting.reject(new Error('work ended'));
    this.pending.clear();
    active.delete(this.work.id);
    if (row && this.work.verify) {
      const { specId, criteria, captures = [] } = this.work.verify;
      const read =
        state === 'done' && summary ? readVerdict(summary, criteria, captures.length) : null;
      const items = await keepProofs(this.deps.db, { ...this.work, specId }, read, captures).catch(
        (error) => {
          this.deps.onFailure?.('proofs_failed', error);
          return read?.map(({ captures: _, ...item }) => item) ?? null;
        },
      );
      await this.deps
        .onVerified?.({
          workId: this.work.id,
          specId,
          items,
          captures,
          broken: captures
            .filter((c) => c.source?.kind === 'journey' && c.source.failed)
            .map((c) => c.label),
        })
        .catch((error) => this.deps.onFailure?.('verified_hook', error));
    } else if (row && this.work.judge) {
      await this.deps
        .onJudged?.({
          workId: this.work.id,
          specId: this.work.judge.specId,
          text: state === 'done' ? summary : null,
        })
        .catch((error) => this.deps.onFailure?.('judged_hook', error));
    } else if (row && this.work.step) {
      await this.deps
        .onStep?.({
          workId: this.work.id,
          ...this.work.step,
          text: state === 'done' ? summary : null,
        })
        .catch((error) => this.deps.onFailure?.('step_hook', error));
    } else if (row && this.work.ask) {
      await this.deps
        .onAsked?.({
          ref: this.work.ask.ref,
          text: state === 'done' ? summary : null,
          failure: detail.failure ?? (state === 'done' ? null : state),
        })
        .catch((error) => this.deps.onFailure?.('ask_hook', error));
    } else if (row && this.work.review) {
      const { specId, propose } = this.work.review;
      await this.deps
        .onReviewed?.({
          workId: this.work.id,
          specId,
          answer: state === 'done' && summary ? readReview(summary) : null,
          propose,
        })
        .catch((error) => this.deps.onFailure?.('reviewed_hook', error));
    } else if (row) {
      const ended = await readWork(this.deps.db, this.work.id);
      this.emit({ work: ended });
      await this.deps
        .onWorkEnded?.({ id: ended.id, specId: ended.specId })
        .catch((error) => this.deps.onFailure?.('work_ended_hook', error));
    }
    if (row)
      await this.deps
        .onFree?.(this.work.projectId)
        .catch((error) => this.deps.onFailure?.('free_hook', error));
  }

  private async closeTrial() {
    const externalId = await withSystem(this.deps.db, async (c) => {
      const found = await c.query<{ external_id: string | null }>(
        'select external_id from sandboxes where project_id = $1',
        [this.work.projectId],
      );
      return found.rows[0]?.external_id;
    });
    if (externalId) await closeAllowance(this.deps, externalId);
  }

  emit(event: { item?: WorkItem; work?: Work; capture?: string }) {
    for (const listener of this.listeners) listener(event);
  }
}

const active = new Map<string, Session>();
/** States after which the agent's commits are taken back (a failed work keeps them in the sandbox). */
/** ACP's error for an agent that has no valid sign-in. */
const AUTH_REQUIRED = -32000;

const DELIVERED_STATES: readonly WorkState[] = ['done', 'stopped', 'waiting_quota'];

/** The project's repository and staging database, as 005 created them. */
async function resourcesOf(
  db: Database,
  projectId: string,
): Promise<{ fullName: string | null; stagingDatabase: string | null }> {
  const rows = await withSystem(db, async (c) => {
    const result = await c.query<{ step: string; external_id: string | null }>(
      "select step, external_id from project_resources where project_id = $1 and step in ('repository', 'database_staging')",
      [projectId],
    );
    return result.rows;
  });
  return {
    fullName: rows.find((r) => r.step === 'repository')?.external_id ?? null,
    stagingDatabase: rows.find((r) => r.step === 'database_staging')?.external_id ?? null,
  };
}

async function setDelivery(db: Database, id: string, delivery: Delivered) {
  await withSystem(db, (c) =>
    c.query('update works set delivery = $2 where id = $1', [id, JSON.stringify(delivery)]),
  );
}

/**
 * Takes the agent's commits back from the sandbox, checks them on Pono's copy, pushes them with a
 * one-hour token and opens (or finds) the pull request to staging. Never throws to the caller's
 * flow: the outcome is kept on the work.
 */
export async function deliver(
  deps: WorkDeps,
  workId: string,
  summary: string | null,
  emit: (work: Work) => void = () => undefined,
  /** The agent was cut in the middle: its files not committed yet are saved too (spec 037). */
  unfinished = false,
): Promise<Delivered | null> {
  if (!deps.changes) return null;
  const changes = { ...deps.changes, host: deps.host };
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{
      project_id: string;
      account_id: string;
      slug: string;
      asked_first: string;
      branch: string | null;
      base_sha: string | null;
      external_id: string | null;
      sealed: string | null;
    }>(
      // The branch is named after what was asked first, not after the last remark (076).
      `select w.project_id, w.account_id, p.slug, w.branch, w.base_sha, s.external_id, d.sealed,
         coalesce((select f.request from works f where f.project_id = w.project_id
           and f.branch = w.branch order by f.created_at limit 1), w.request) as asked_first
       from works w join projects p on p.id = w.project_id
       left join sandboxes s on s.project_id = w.project_id
       left join branch_databases d on d.project_id = w.project_id and d.branch = w.branch and d.removed_at is null
       where w.id = $1`,
      [workId],
    );
    return found.rows[0];
  });
  if (!row?.branch || !row.base_sha || !row.external_id) return null;
  const { fullName } = await resourcesOf(deps.db, row.project_id);
  if (!fullName) return null;
  await setDelivery(deps.db, workId, { state: 'delivering' });
  emit(await readWork(deps.db, workId));
  let token: string | null = null;
  let outcome: Delivered;
  try {
    token = (await changes.code.repositoryToken(fullName)).token;
    const mirror = await refreshMirror(changes, fullName, token);
    const knownSecrets = [
      ...(row.sealed
        ? [
            decodeURIComponent(
              new URL(deps.vault.open(row.sealed, `database:${row.project_id}`)).password,
            ),
          ]
        : []),
      // Every secret of the application, both scopes: none may leave in a commit (C8).
      ...(deps.secrets ? await secretValues(deps.secrets, row.account_id, row.project_id) : []),
    ];
    const input = {
      externalId: row.external_id,
      mirror,
      dir: workDir(deps.host.base.home, row.slug),
      branch: row.branch,
      base: row.base_sha,
      knownSecrets,
    };
    const saved = unfinished && (await saveUnfinished(changes, input));
    let back = await takeBack(changes, input);
    if (saved && back.state === 'refused') {
      // The unfinished files hold what may not leave (a secret, a CI file): the agent's own commits
      // go without them.
      await dropUnfinished(changes, input);
      back = await takeBack(changes, input);
    }
    if (back.state === 'nothing') outcome = { state: 'nothing' };
    else if (back.state === 'refused') outcome = { state: 'refused', refusals: back.refusals };
    else {
      await pushChecked(changes, { mirror, fullName, token, branch: row.branch, sha: back.sha });
      // Does the application answer in the sandbox? Asked once, at delivery.
      const probe = await deps.host
        .run(
          row.external_id,
          `curl -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:${PREVIEW_PORT}/ || true`,
          20_000,
        )
        .catch(() => ({ stdout: '' }));
      const preview = Number(probe.stdout.trim()) || null;
      // The spec's tasks, as the agent ticked them (spec 017).
      const tasksPath = `specs/${row.branch}/tasks.md`;
      const tasksText = (await filesAt(mirror, back.sha, [tasksPath]))[tasksPath];
      const tasks = tasksText ? taskCount(tasksText) : null;
      const specPath = `specs/${row.branch}/spec.md`;
      const specText = (await filesAt(mirror, back.sha, [specPath]))[specPath];
      const criteria = specText ? criteriaIn(specText) : [];
      // Journeys that do not read are never played: said in the pull request, not only kept (038).
      const journeysFile = journeysPath(row.branch);
      const journeysText = (await filesAt(mirror, back.sha, [journeysFile]))[journeysFile];
      const journeyProblems = journeysText ? readJourneys(journeysText).problems : [];
      const facts = { ...back.stats, preview, ...(tasks?.total ? { tasks } : {}) };
      const names = await namesIn(mirror);
      const base = names.includes('staging') ? 'staging' : 'main';
      // The plan changed: Pono says whether it reads, never blocks (spec 014, C9).
      // The pages the delivery touched, for the separate verifier (spec 020).
      const touched = changedPages(back.paths);
      if (touched.length)
        await withSystem(deps.db, (c) =>
          c.query(
            `update works set pages = array(select distinct unnest(pages || $2::text[])) where id = $1`,
            [workId, touched],
          ),
        );
      const planText = back.paths.includes(PLAN_FILES.plan)
        ? (await filesAt(mirror, back.sha, [PLAN_FILES.plan]))[PLAN_FILES.plan]
        : undefined;
      const planCheck = planText ? readPlan(planText) : null;
      const methodText = back.paths.includes(PLAN_FILES.method)
        ? (await filesAt(mirror, back.sha, [PLAN_FILES.method]))[PLAN_FILES.method]
        : undefined;
      const methodCheck = methodText ? readMethod(methodText) : null;
      const pr = await changes.code.pullRequest(token, fullName, {
        head: row.branch,
        base,
        title: prTitle(row.asked_first),
        body: [
          summary ?? '',
          '',
          '---',
          'Checked by Pono:',
          `- ${back.commits} commit(s), ${facts.files} file(s), +${facts.insertions} / -${facts.deletions} lines`,
          '- no CI file, no secret, size under the limit',
          ...(tasks && tasks.total
            ? [`- tasks ticked: ${tasks.done} of ${tasks.total} (${tasksPath})`]
            : []),
          ...(journeyProblems.length
            ? [
                `- ${journeysFile}: ${journeyProblems.length} problem(s) to fix, the journeys they are in are not played`,
                ...journeyProblems.slice(0, 5).map((p) => `  - ${p}`),
              ]
            : []),
          ...(planCheck
            ? planCheck.problems.length
              ? [
                  `- ${PLAN_FILES.plan}: ${planCheck.problems.length} problem(s) to fix`,
                  ...planCheck.problems.map((p) => `  - ${p}`),
                ]
              : [`- ${PLAN_FILES.plan} reads well. ${planLine(planCheck.summary!)}`]
            : []),
          ...(methodCheck
            ? methodCheck.problems.length
              ? [
                  `- ${PLAN_FILES.method}: ${methodCheck.problems.length} problem(s) to fix`,
                  ...methodCheck.problems.map((p) => `  - ${p}`),
                ]
              : [`- ${PLAN_FILES.method} reads well.`]
            : []),
          preview
            ? `- the application answers in the sandbox (HTTP ${preview})`
            : '- the application was not running in the sandbox',
        ].join('\n'),
      });
      outcome = {
        state: 'pushed',
        sha: back.sha,
        prNumber: pr.number,
        prUrl: pr.url,
        commits: back.commits,
        facts,
        ...(criteria.length ? { criteria } : {}),
      };
    }
  } catch (error) {
    deps.onFailure?.('delivery_failed', error);
    outcome = { state: 'failed', reason: error instanceof AppError ? error.code : 'git_failed' };
  } finally {
    if (token) await changes.code.revoke(token).catch(() => undefined);
  }
  await setDelivery(deps.db, workId, outcome);
  emit(await readWork(deps.db, workId));
  return outcome;
}

/** The database of a branch, created once (spec 008, E5); `null` without a staging database. */
async function branchDatabase(
  deps: WorkDeps,
  project: { id: string; accountId: string },
  branch: string,
): Promise<{ host: string; uri: string } | null> {
  const databases = deps.changes?.databases;
  if (!databases) return null;
  const { stagingDatabase } = await resourcesOf(deps.db, project.id);
  if (!stagingDatabase) return null;
  const context = `database:${project.id}`;
  const known = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ host: string; sealed: string }>(
      'select host, sealed from branch_databases where project_id = $1 and branch = $2 and removed_at is null',
      [project.id, branch],
    );
    return found.rows[0];
  });
  if (known) return { host: known.host, uri: deps.vault.open(known.sealed, context) };
  const live = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ n: number }>(
      'select count(*)::int n from branch_databases where project_id = $1 and removed_at is null',
      [project.id],
    );
    return found.rows[0]?.n ?? 0;
  });
  if (live >= MAX_BRANCH_DATABASES) throw new AppError('database_branches_full', 409);
  const made = await databases.create(stagingDatabase, branch).catch((error: { code?: string }) => {
    throw new AppError(
      error.code === 'database_branches_full' ? 'database_branches_full' : 'database_failed',
      502,
    );
  });
  await withSystem(deps.db, (c) =>
    c.query(
      'insert into branch_databases (project_id, account_id, branch, external_id, host, sealed) values ($1, $2, $3, $4, $5, $6)',
      [
        project.id,
        project.accountId,
        branch,
        made.id,
        made.host,
        deps.vault.seal(made.connectionUri, context),
      ],
    ),
  );
  return { host: made.host, uri: made.connectionUri };
}

/** Kete rule: ten branches at most in a staging database. */
const MAX_BRANCH_DATABASES = 10;

/** A pull request was merged or closed: its branch's database goes (webhook, never polling). */
export async function branchClosed(
  deps: WorkDeps,
  input: { fullName: string; branch: string },
): Promise<boolean> {
  const databases = deps.changes?.databases;
  if (!databases) return false;
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{
      id: string;
      external_id: string;
      project_id: string;
      account_id: string;
      staging: string | null;
    }>(
      `select d.id, d.external_id, d.project_id, d.account_id,
              (select external_id from project_resources where project_id = d.project_id and step = 'database_staging') staging
       from branch_databases d
       join project_resources r on r.project_id = d.project_id and r.step = 'repository' and r.external_id = $1
       where d.branch = $2 and d.removed_at is null`,
      [input.fullName, input.branch],
    );
    return found.rows[0];
  });
  if (!row?.staging) return false;
  await databases.remove(row.staging, row.external_id);
  await withSystem(deps.db, async (c) => {
    await c.query('update branch_databases set removed_at = now() where id = $1', [row.id]);
    await recordJournal(c, {
      accountId: row.account_id,
      actor: 'pono',
      kind: 'database.branch_removed',
      subject: input.branch,
      data: { branch: input.branch },
    });
  });
  return true;
}

/**
 * Pono itself merged or abandoned the branch (spec 024d): its database goes now, so the next spec
 * never waits for the code host's event to find a free database branch.
 */
export async function releaseBranch(
  deps: WorkDeps,
  projectId: string,
  branch: string,
): Promise<boolean> {
  const { fullName } = await resourcesOf(deps.db, projectId);
  if (!fullName) return false;
  return branchClosed(deps, { fullName, branch });
}
const MAX_CONTINUATIONS = 3;
/** Before a second try at a capture that did not come. */
const RETAKE_MS = 8000;
/** An agent that says nothing for this long is stuck: less than what puts its sandbox to sleep. */
const SILENCE_MS = 10 * 60_000;
/** What a stuck agent has to end its turn once asked to. */
const CANCEL_MS = 60_000;

/**
 * One start at a time in a project (038): a work, a verifier, a review and a preview all use the
 * same folder, and a start takes long before its work is written. Whoever comes second sees it.
 */
const starting = new Map<string, Promise<unknown>>();
async function oneAtATime<T>(projectId: string, start: () => Promise<T>): Promise<T> {
  const before = starting.get(projectId) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(start);
  starting.set(projectId, mine);
  try {
    return await mine;
  } finally {
    if (starting.get(projectId) === mine) starting.delete(projectId);
  }
}

// ── Use cases ───────────────────────────────────────────────────────────────────────────────────

async function readWork(db: Database, id: string): Promise<Work> {
  const row = await withSystem(db, async (c) => {
    const result = await c.query<WorkRow>(
      `select ${WORK_COLUMNS} from works w join projects p on p.id = w.project_id where w.id = $1`,
      [id],
    );
    return result.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return toWork(row);
}

/**
 * The bridge of the project's sandbox: started (with its key) and published when missing or older
 * than this server. Called only when a work starts, so no other work of the project uses it.
 */
async function ensureBridge(
  deps: WorkDeps,
  project: Project,
  externalId: string,
): Promise<{ url: string; key: string }> {
  const saved = await withSystem(deps.db, async (c) => {
    const result = await c.query<{ bridge_url: string | null; bridge_sealed: string | null }>(
      'select bridge_url, bridge_sealed from sandboxes where project_id = $1',
      [project.id],
    );
    return result.rows[0];
  });
  const key = saved?.bridge_sealed
    ? deps.vault.open(saved.bridge_sealed, bridgeContext(project.id))
    : randomBytes(32).toString('base64url');
  const current = async (url: string) =>
    (await deps.bridge.health(url))?.version === BRIDGE_VERSION;
  if (saved?.bridge_url && (await current(saved.bridge_url))) return { url: saved.bridge_url, key };
  const source = BRIDGE_SOURCE.toString('base64');
  const installed = await deps.host.run(
    externalId,
    [
      'mkdir -p ~/pono && cd ~/pono',
      '[ -f package.json ] || npm init -y >/dev/null',
      `[ -d node_modules/ws ] || npm install --no-audit --no-fund --silent --save-exact ${BRIDGE_PACKAGES.join(' ')}`,
      `echo ${source} | base64 -d > bridge.cjs`,
      // An older bridge and its agent leave first; the brackets keep this very command out of the match.
      "(pkill -f 'pono/node_modules/[.]bin/' || true)",
      "(pkill -xf 'node bridge[.]cjs' || true)",
      'echo bridge-ready',
    ].join(' && '),
    180_000,
  );
  if (!installed.stdout.includes('bridge-ready')) throw new AppError('environment_failed', 502);
  await deps.host.start(
    externalId,
    // An empty environment: the host's own variables (its tokens) never reach the bridge or the agent.
    `cd ~/pono && env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8 BRIDGE_KEY=${key} BRIDGE_PORT=${BRIDGE_PORT} node bridge.cjs >> bridge.log 2>&1`,
    'pono-bridge',
  );
  const { url } = await deps.host.publishPort(externalId, BRIDGE_PORT);
  for (let i = 0; i < 20 && !(await current(url)); i += 1) await sleep(deps)(1000);
  if (!(await current(url))) throw new AppError('bridge_unreachable', 502);
  await withSystem(deps.db, (c) =>
    c.query(
      'update sandboxes set bridge_url = $2, bridge_sealed = $3, updated_at = now() where project_id = $1',
      [project.id, url, deps.vault.seal(key, bridgeContext(project.id))],
    ),
  );
  return { url, key };
}

/**
 * The work folder on a branch, with that branch's database, the application's secrets and the
 * network they need: for a work, and to show or verify a spec other than the last one built (038).
 */
async function prepareFolder(
  deps: WorkDeps,
  person: Person,
  project: Project,
  sandbox: { externalId: string; network: readonly string[] },
  wanted: { branch: string } | { prompt: string },
) {
  const dir = workDir(deps.host.base.home, project.slug);
  // The project's code on the work's branch, and that branch's own database (spec 008).
  let branch: string | null = null;
  let baseSha: string | null = null;
  let database: { host: string; uri: string } | null = null;
  // How the work is checked: the project's method, else Pono's base method (spec 018).
  let quality = effectiveMethod(null).quality;
  const { fullName } = deps.changes ? await resourcesOf(deps.db, project.id) : { fullName: null };
  if (deps.changes && fullName) {
    const changes = { ...deps.changes, host: deps.host };
    const { token } = await deps.changes.code.repositoryToken(fullName);
    try {
      const mirror = await refreshMirror(changes, fullName, token);
      const used = await withSystem(deps.db, async (c) => {
        const found = await c.query<{ branch: string }>(
          'select distinct branch from works where project_id = $1 and branch is not null',
          [project.id],
        );
        return found.rows.map((row) => row.branch);
      });
      branch =
        'branch' in wanted
          ? wanted.branch
          : nextBranch([...(await namesIn(mirror)), ...used], wanted.prompt);
      // The branch's last delivery failed: its commits wait in the sandbox, kept for this work.
      const last = await withSystem(deps.db, async (c) => {
        const found = await c.query<{ state: string | null }>(
          `select delivery->>'state' as state from works
           where project_id = $1 and branch = $2 and kind = 'build'
             and delivery->>'state' in ('failed', 'pushed', 'refused')
           order by created_at desc limit 1`,
          [project.id, branch],
        );
        return found.rows[0]?.state ?? null;
      });
      baseSha = await sendCode(changes, {
        externalId: sandbox.externalId,
        mirror,
        dir,
        branch,
        keepUndelivered: last === 'failed',
      });
      quality = effectiveMethod(
        (await filesAt(mirror, baseSha, [PLAN_FILES.method]))[PLAN_FILES.method],
      ).quality;
    } finally {
      await deps.changes.code.revoke(token).catch(() => undefined);
    }
    database = await branchDatabase(deps, { id: project.id, accountId: person.id }, branch);
  } else {
    await deps.host.run(
      sandbox.externalId,
      `mkdir -p ${dir} && cd ${dir} && (git rev-parse --git-dir >/dev/null 2>&1 || git init -q -b main) && git config user.name "Pono agent" && git config user.email agent@pono.invalid`,
      60_000,
    );
  }
  // The application's development secrets and the services they call (spec 021).
  const app = deps.secrets
    ? await developmentSecrets(deps.secrets, person.id, project.id)
    : { variables: {}, hosts: [] };
  // The network list: the relay (its address can change), the package registry, only this
  // branch's database, and the services of the secrets the person gave.
  const network = networkAllowList(deps.relayUrl, [
    ...PACKAGE_REGISTRIES,
    ...(database ? [database.host] : []),
    ...app.hosts,
    ...(await signInHosts(deps, person, project.slug)),
  ]);
  if (network.join(',') !== sandbox.network.join(',')) {
    await deps.host.setNetwork(sandbox.externalId, network);
    await withSystem(deps.db, (c) =>
      c.query('update sandboxes set network = $2, updated_at = now() where project_id = $1', [
        project.id,
        network,
      ]),
    );
  }
  // The application's variables, single-quoted and checked in the sandbox (C4, C5).
  for (const [file, variables] of [
    [BRANCH_ENV_FILE, database ? { DATABASE_URL: database.uri } : {}],
    [APP_ENV_FILE, app.variables],
  ] as const) {
    const written = await writeEnvFile(deps.host, sandbox.externalId, file, variables);
    if (!written.ok)
      deps.onFailure?.(
        'app_env_mismatch',
        new Error(`not whole: ${written.mismatches.join(', ')}`),
      );
  }
  return { dir, branch, baseSha, database, quality, app };
}

/** The branch the work folder is on, empty when it holds no code yet. */
async function folderBranch(deps: WorkDeps, externalId: string, slug: string): Promise<string> {
  const dir = workDir(deps.host.base.home, slug);
  const read = await deps.host.run(
    externalId,
    `cd ${dir} 2>/dev/null && git branch --show-current || true`,
    20_000,
  );
  return read.stdout.trim();
}

/** Puts a spec's branch in the work folder when another one is there; true when it was changed. */
async function folderOn(
  deps: WorkDeps,
  person: Person,
  project: Project,
  sandbox: { externalId: string; network: readonly string[] },
  branch: string,
): Promise<boolean> {
  if (!deps.changes || (await folderBranch(deps, sandbox.externalId, project.slug)) === branch)
    return false;
  await prepareFolder(deps, person, project, sandbox, { branch });
  return true;
}

/**
 * The application as one spec left it (038): its branch is put back in the work folder and the
 * application started again. While an agent works on another branch, its folder is not touched.
 */
export async function previewSpec(
  deps: WorkDeps,
  person: Person,
  slug: string,
  specId: string,
): Promise<{ url: string; expiresAt: Date }> {
  if (!/^[0-9a-f-]{36}$/.test(specId)) throw new AppError('not_found', 404);
  const project = await findProject(deps.db, person.id, slug);
  return oneAtATime(project.id, async () => {
    const found = await withAccount(deps.db, person.id, (c) =>
      c.query<{ branch: string }>(
        `select branch from works where project_id = $1 and spec_id = $2 and account_id = $3
           and kind = 'build' and branch is not null order by created_at desc limit 1`,
        [project.id, specId, person.id],
      ),
    );
    const branch = found.rows[0]?.branch;
    if (!branch) throw new AppError('not_found', 404);
    // Asleep since the agent stopped: woken, as for a verification.
    let sandbox = await sandboxOf(deps, person, slug);
    if (sandbox.state !== 'running') sandbox = await openSandbox(deps, person, slug);
    if (sandbox.state !== 'running' || !sandbox.externalId)
      throw new AppError('sandbox_not_running', 409);
    const { externalId, network } = sandbox;
    if ((await folderBranch(deps, externalId, slug)) !== branch) {
      if (await projectBusy(deps, project.id)) throw new AppError('preview_other_spec', 409);
      await folderOn(deps, person, project, { externalId, network }, branch);
    } else {
      const link = await previewSandbox(deps, person, slug).catch(() => null);
      if (link) return link;
    }
    const dir = workDir(deps.host.base.home, slug);
    if (!(await startPreview(deps, { externalId, dir })))
      throw new AppError('preview_unavailable', 409);
    return previewSandbox(deps, person, slug);
  });
}

interface StartOptions {
  branch?: string;
  /** The spec this work builds (spec 009): its branch, and what the agent is told. */
  spec?: {
    id: string;
    number: string;
    title: string;
    request?: string;
    criteria: readonly string[];
    /** The spec's tasks (spec 017): the agent writes them down and ticks them. */
    tasks?: readonly string[];
    /** Where its journeys last broke (spec 076). */
    broken?: readonly string[];
  };
  /** A follow-up work keeps the spec of the work it continues. */
  specId?: string;
}

/** Starts a work: the sandbox is opened if needed, the agent gets a pass and the request. */
export async function startWork(
  deps: WorkDeps,
  person: Person,
  slug: string,
  input: unknown,
  options: StartOptions = {},
): Promise<Work> {
  if (options.branch && !BRANCH_PATTERN.test(options.branch))
    throw new AppError('invalid_work', 400);
  const parsed = NewWork.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_work', 400);
  const { prompt, agent } = parsed.data;
  const runtime = deps.runtimes.find((r) => r.agent === agent);
  if (!runtime) throw new AppError('agent_unavailable', 409);
  const project = await findProject(deps.db, person.id, slug);
  if (!(await mayWork(deps, person, slug, agent))) throw new AppError('agent_not_connected', 409);
  return oneAtATime(project.id, () => launchWork(deps, person, project, runtime, prompt, options));
}

/** An agent added after the sandbox was built is installed now. */
async function installAgent(deps: WorkDeps, externalId: string, runtime: AgentRuntime) {
  const installed = await deps.host.run(
    externalId,
    `cd ~/pono && ([ -x node_modules/.bin/${runtime.adapter} ] || npm install --no-audit --no-fund --silent --save-exact ${runtime.packages.join(' ')}) && echo agent-ready`,
    300_000,
  );
  if (!installed.stdout.includes('agent-ready')) throw new AppError('environment_failed', 502);
}

async function launchWork(
  deps: WorkDeps,
  person: Person,
  project: Project,
  runtime: AgentRuntime,
  prompt: string,
  options: StartOptions,
): Promise<Work> {
  const slug = project.slug;
  const agent = runtime.agent;
  if (await projectBusy(deps, project.id)) throw new AppError('work_busy', 409);

  let sandbox = await sandboxOf(deps, person, slug);
  if (sandbox.state !== 'running') sandbox = await openSandbox(deps, person, slug);
  if (sandbox.state !== 'running' || !sandbox.externalId) {
    throw new AppError(sandbox.failure ?? 'sandbox_not_running', 409);
  }
  const bridge = await ensureBridge(deps, project, sandbox.externalId);
  await installAgent(deps, sandbox.externalId, runtime);
  const { dir, branch, baseSha, database, quality, app } = await prepareFolder(
    deps,
    person,
    project,
    { externalId: sandbox.externalId, network: sandbox.network },
    options.branch ? { branch: options.branch } : { prompt },
  );
  const outside = (await deps.outside?.list(project.id)) ?? [];
  const standing = (await deps.instructions?.(project.id)) ?? null;
  const skills = deps.skills
    ? await deps.skills(person.id, project.id, quality.skills)
    : proposedSkills(quality.skills);
  await deps.host.run(sandbox.externalId, clearSkillsCommand(runtime.skillsDir), 30_000);
  const { pass, environment } = await agentAccess(deps, person, slug, agent, sandbox.externalId);
  const health = await deps.bridge.health(bridge.url);
  const since = health?.seq ?? 0;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, branch, base_sha, spec_id, image_sources)
       values ($1, $2, $3, $4, 'starting', $5, $5, $6, $7, $8, $9) returning id`,
      [
        project.id,
        person.id,
        agent,
        prompt,
        since,
        branch,
        baseSha,
        options.spec?.id ?? options.specId ?? null,
        quality.images,
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'work.started',
      subject: project.slug,
      data: { work: inserted.rows[0]!.id, agent, ...(branch ? { branch } : {}) },
    });
    return inserted.rows[0]!.id;
  });
  const session = new Session(
    deps,
    {
      id,
      accountId: person.id,
      projectId: project.id,
      slug: project.slug,
      agent,
      externalId: sandbox.externalId,
      language: languageOf(options.spec?.request ?? prompt),
    },
    runtime,
    bridge,
    since,
  );
  active.set(id, session);
  void drive(session, {
    env: agentEnvironment(deps.host.base, {
      ...app.variables,
      ...environment,
      ...(database ? { DATABASE_URL: database.uri } : {}),
    }),
    files: [
      ...runtime.files(deps.relayUrl),
      // The project's skills, readable by path by any agent, and where the agent finds its own.
      ...filesOfSkills(skills, SKILLS_ROOT),
      ...readyFeatureFiles(),
      ...(runtime.skillsDir ? filesOfSkills(skills, runtime.skillsDir) : []),
    ],
    dir,
    prompt,
    tools: {
      url: deps.relayUrl.replace(/\/model\/?$/, '/mcp'),
      pass,
    },
    notes: [
      ...(options.spec
        ? [
            `This work builds spec ${options.spec.number}: ${options.spec.title}.`,
            ...(options.spec.request && options.spec.request !== prompt
              ? [
                  `The spec's request, as the person wrote it: ${options.spec.request} The request above is a follow-up on this spec, on the same branch.`,
                ]
              : []),
            AGENT_NOTE,
            ...(options.spec.criteria.length
              ? [
                  `Its acceptance criteria: ${options.spec.criteria.map((c, i) => `(${i + 1}) ${c}`).join(' ')}`,
                ]
              : []),
            ...(options.spec.tasks?.length
              ? [`Its tasks: ${options.spec.tasks.map((t, i) => `(${i + 1}) ${t}`).join(' ')}`]
              : []),
            ...(options.spec.broken?.length ? [brokenNote(options.spec.broken)] : []),
            ...(branch ? [specFilesNote(branch)] : []),
            ...(branch ? [journeysNote(branch)] : []),
          ]
        : []),
      ...(branch
        ? [`You are on the git branch ${branch}. Commit there; do not switch branches.`]
        : []),
      ...(standing ? [standing] : []),
      ...(database && deps.changes?.databases ? [deps.changes.databases.agentHint] : []),
      ...(deps.secrets ? [secretsNote(Object.keys(app.variables), APP_ENV_FILE)] : []),
      ...(skills.length ? [skillsNote(skills, deps.host.base.home)] : []),
      // The ready features (spec 023): copied by the agent instead of written again.
      readyFeaturesNote(`${deps.host.base.home}/.pono/features`),
    ],
    toolNotes: [
      ...(deps.images ? [imagesNote(quality.images)] : []),
      ...(outside.length ? [outsideNote(outside.map((t) => t.name))] : []),
    ],
  }).catch(async (error) => {
    deps.onFailure?.('work_failed', error);
    await session.finish('failed', {
      failure: error instanceof AppError ? error.code : 'agent_error',
    });
  });
  return readWork(deps.db, id);
}

/** Pono's skills named by the method, when no person chooses (the bench, a server without library). */
const proposedSkills = (names: readonly string[]): AgentSkill[] =>
  names.flatMap((name) => {
    const files = skillFiles([name], '').files;
    return files.length
      ? [
          {
            name,
            description: '',
            design: true,
            files: files.map((f) => ({ path: f.path.slice(name.length + 2), content: f.content })),
          },
        ]
      : [];
  });

/** How long an agent may take to answer its first messages. */
const AGENT_START_MS = 120_000;

/** An agent that never answers fails its work instead of holding it open. */
async function answered<T>(asked: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('the agent did not start')), AGENT_START_MS);
  });
  return Promise.race([asked, late]).finally(() => clearTimeout(timer));
}

async function drive(
  session: Session,
  input: {
    env: Record<string, string>;
    files: SkillFile[];
    dir: string;
    prompt: string;
    notes: string[];
    /** Pono's tools for the agent (share_progress), when the agent can reach an HTTP MCP server. */
    tools: { url: string; pass: string } | null;
    /** The prompt as given (the verifier's text and captures), instead of Pono's instructions. */
    blocks?: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[];
    /** Said only when the agent has Pono's tools (the images tools, spec 018b). */
    toolNotes?: string[];
  },
) {
  await session.connect();
  session.link!.send({
    type: 'start',
    adapter: session.runtime.adapter,
    ...(session.runtime.adapterArgs ? { args: session.runtime.adapterArgs } : {}),
    env: input.env,
    files: input.files,
    cwd: input.dir,
  });
  const ready = (await answered(
    session.request('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    }),
  )) as
    | {
        agentCapabilities?: {
          mcpCapabilities?: { http?: boolean };
          promptCapabilities?: { image?: boolean };
        };
      }
    | undefined;
  const withTools = !!input.tools && ready?.agentCapabilities?.mcpCapabilities?.http === true;
  const seesImages = ready?.agentCapabilities?.promptCapabilities?.image === true;
  const mcpServers =
    withTools && input.tools
      ? [
          {
            type: 'http',
            name: 'pono',
            url: input.tools.url,
            headers: [{ name: 'Authorization', value: `Bearer ${input.tools.pass}` }],
          },
        ]
      : [];
  const notes = withTools
    ? [...input.notes, SHARE_PROGRESS_NOTE, LOOK_NOTE, ...(input.toolNotes ?? [])]
    : input.notes;
  const created = (await answered(
    session.request('session/new', { cwd: input.dir, mcpServers }),
  )) as {
    sessionId: string;
  };
  if (session.runtime.mode) {
    await session
      .request('session/set_mode', { sessionId: created.sessionId, modeId: session.runtime.mode })
      .catch(() => undefined);
  }
  await withSystem(session.deps.db, (c) =>
    c.query(
      "update works set state = 'running', session_id = $2, started_at = now() where id = $1 and state = 'starting'",
      [session.work.id, created.sessionId],
    ),
  );
  const prompt = session.request('session/prompt', {
    sessionId: created.sessionId,
    prompt: input.blocks
      ? input.blocks.filter((block) => block.type === 'text' || seesImages)
      : [{ type: 'text', text: instructions(input.prompt, input.dir, notes) }],
  });
  await withSystem(session.deps.db, (c) =>
    c.query('update works set prompt_rpc_id = $2 where id = $1', [
      session.work.id,
      session.promptId,
    ]),
  );
  session.emit({ work: await readWork(session.deps.db, session.work.id) });
  await prompt.catch(() => undefined); // the end is handled when the answer arrives (promptEnded)
}

/** A new request on the branch of an ended work: same branch, same pull request (spec 008). */
export async function continueWork(
  deps: WorkDeps,
  person: Person,
  id: string,
  input: unknown,
  spec?: {
    id: string;
    number: string;
    title: string;
    request: string;
    criteria: readonly string[];
    tasks?: readonly string[];
    broken?: readonly string[];
  },
  /** Another agent takes over (spec 037); the ended work's by default. */
  agent?: CodingAgent,
): Promise<Work> {
  const work = await workOf(deps, person, id);
  if (LIVE_STATES.includes(work.state)) throw new AppError('work_busy', 409);
  const prompt = (input as { prompt?: unknown } | null)?.prompt;
  return startWork(
    deps,
    person,
    work.projectSlug,
    { prompt, agent: agent ?? work.agent },
    {
      ...(work.branch ? { branch: work.branch } : {}),
      ...(work.specId ? { specId: work.specId } : {}),
      ...(spec ? { spec } : {}),
    },
  );
}

/**
 * The separate verifier (spec 018, C5 of 17 December): after a spec's pull request is delivered, a
 * new session of the person's agent, in an empty folder and without Pono's tools, receives only the
 * criteria and captures of the pages the method names, and answers one verdict per criterion.
 * Returns null when it cannot run now (no sandbox, a work running, the method turns it off).
 */
export async function startVerify(
  deps: WorkDeps,
  person: Person,
  input: {
    slug: string;
    specId: string;
    criteria: readonly string[];
    asked?: string;
    fallback?: boolean;
    checks?: () => Promise<{ state: ChecksState }>;
  },
): Promise<{ workId: string } | null> {
  if (!input.criteria.length) return null;
  const project = await findProject(deps.db, person.id, input.slug);
  return oneAtATime(project.id, () => launchVerify(deps, person, project, input));
}

async function launchVerify(
  deps: WorkDeps,
  person: Person,
  project: Project,
  input: {
    slug: string;
    specId: string;
    criteria: readonly string[];
    asked?: string;
    fallback?: boolean;
    checks?: () => Promise<{ state: ChecksState }>;
  },
): Promise<{ workId: string } | null> {
  const last = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{
      agent: CodingAgent;
      busy: boolean;
      pages: string[];
      branch: string | null;
      id: string;
      sha: string | null;
    }>(
      `select w.agent, w.branch, w.id,
         (select b.delivery ->> 'sha' from works b where b.spec_id = $2 and b.kind = 'build'
          and b.delivery ->> 'sha' is not null order by b.created_at desc limit 1) as sha,
         (select coalesce(array_agg(distinct p), '{}') from works b, unnest(b.pages) p
          where b.spec_id = $2 and b.kind = 'build') as pages,
         exists (select 1 from works b where b.project_id = $1 and b.state in ('starting', 'running')) as busy
       from works w where w.spec_id = $2 and w.kind = 'build' order by w.created_at desc limit 1`,
      [project.id, input.specId],
    );
    return found.rows[0];
  });
  if (!last || last.busy) return null;
  // The builder's agent, unless it is at its limit and another one is free (spec 037).
  if (input.fallback !== false) last.agent = await ableAgent(deps, person.id, last.agent);
  const runtime = deps.runtimes.find((r) => r.agent === last.agent);
  if (!runtime) return null;
  // An asleep sandbox is woken, as for a work: a separate session never gives up on it silently.
  let sandbox = await sandboxOf(deps, person, input.slug);
  if (sandbox.state !== 'running') {
    sandbox = await openSandbox(deps, person, input.slug).catch(() => sandbox);
  }
  if (sandbox.state !== 'running' || !sandbox.externalId) return null;
  const externalId = sandbox.externalId;
  const dir = workDir(deps.host.base.home, project.slug);
  // Another spec was built or shown since: this one's code comes back first (038).
  if (last.branch)
    await folderOn(deps, person, project, { externalId, network: sandbox.network }, last.branch);
  // The method of the branch as the agent left it: its pages, and whether to verify at all.
  const methodFile = await deps.host
    .run(externalId, `cat ${dir}/${PLAN_FILES.method} 2>/dev/null || true`, 20_000)
    .catch(() => ({ stdout: '' }));
  const quality = effectiveMethod(methodFile.stdout.trim() || null).quality;
  if (!quality.verify) return null;
  const captures: Capture[] = [];
  const language = languageOf(input.criteria.join('\n'));
  // The method's pages, then those the agent looked at while building and those the delivery touched (six at most).
  const pages = [...new Set([...quality.pages, ...last.pages])].slice(0, 6);
  // Each page as it is on staging, given just before its new capture (spec 024e).
  const before = await stagingLooks(deps, project.id, pages);
  const looks: { path: string; device: 'desktop' | 'phone'; mime: string; bytes: Buffer }[] = [];
  for (const path of pages) {
    for (const device of ['desktop', 'phone'] as const) {
      const shot = await photograph(deps, {
        externalId,
        dir,
        path,
        language,
        ...(device === 'phone' ? { width: PHONE_WIDTH } : {}),
      }).catch(() => null);
      if (!shot) continue;
      const old = before.get(`${path} ${device}`);
      if (old)
        captures.push({
          label: `${path} on ${device}, before this spec`,
          data: old.bytes.toString('base64'),
          mimeType: old.mime,
          source: { kind: 'page', path, device, before: true },
        });
      captures.push({
        // The same head on a phone: said once.
        label: `${path} on ${device}${device === 'desktop' ? headSaid(shot.head) : ''}`,
        data: shot.bytes.toString('base64'),
        mimeType: shot.mime,
        source: { kind: 'page', path, device, before: false },
      });
      looks.push({ path, device, mime: shot.mime, bytes: shot.bytes });
    }
  }
  await keepLooks(
    deps,
    { projectId: project.id, accountId: person.id, specId: input.specId },
    looks,
  );
  // The build's own capture did not come: the person sees this one instead of nothing (076).
  const shown = looks.find((look) => look.device === 'desktop');
  if (shown && last.sha)
    await withSystem(deps.db, (c) =>
      c.query(
        `insert into captures (work_id, account_id, key, mime, bytes)
         select $1, $2, $3, $4, $5 where not exists (select 1 from captures where work_id = $1)`,
        [last.id, person.id, last.sha, shown.mime, shown.bytes],
      ),
    );
  // The journeys the agent wrote for the criteria that need actions (spec 024c): played, never
  // blocking; a wrong file is said in the journal and the pages alone are judged.
  const journeysFile = await deps.host
    .run(
      externalId,
      `cd ${dir} && b=$(git rev-parse --abbrev-ref HEAD) && cat "${journeysPath('$b')}" 2>/dev/null || true`,
      20_000,
    )
    .catch(() => ({ stdout: '' }));
  const journeys = journeysFile.stdout.trim()
    ? readJourneys(journeysFile.stdout)
    : { journeys: [], problems: [], lang: undefined };
  if (journeys.journeys.length) {
    captures.push(
      ...(await playJourneys(deps, {
        externalId,
        dir,
        journeys: journeys.journeys,
        max: JOURNEY_SHOTS_MAX,
        language: journeys.lang ?? language,
      }).catch(() => [])),
    );
  }
  // Read after the journeys: what they did is counted.
  const told = await readFigures(deps.host, externalId, new Date());
  const passed = await readChecks(input);
  const facts = [
    told,
    await readChanges(deps.host, externalId, dir),
    passed,
    passed && (await readTests(deps.host, externalId, dir)),
  ].filter((fact) => fact !== null);
  const bridge = await ensureBridge(deps, project, externalId);
  const verifyDir = `${deps.host.base.home}/verify`;
  await deps.host.run(externalId, `rm -rf ${verifyDir} && mkdir -p ${verifyDir}`, 20_000);
  const { environment } = await agentAccess(deps, person, input.slug, last.agent, externalId);
  const health = await deps.bridge.health(bridge.url);
  const since = health?.seq ?? 0;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, spec_id, kind, duty)
       values ($1, $2, $3, $4, 'starting', $5, $5, $6, 'verify', $7) returning id`,
      [
        project.id,
        person.id,
        last.agent,
        'Verify the criteria',
        since,
        input.specId,
        JSON.stringify({
          verify: { specId: input.specId, criteria: input.criteria.length },
        } satisfies Duty),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: 'pono',
      kind: 'work.verify_started',
      subject: project.slug,
      data: {
        work: inserted.rows[0]!.id,
        captures: captures.length,
        journeys: journeys.journeys.length,
        ...(journeys.problems.length ? { journeyProblems: journeys.problems.slice(0, 5) } : {}),
      },
    });
    return inserted.rows[0]!.id;
  });
  const session = new Session(
    deps,
    {
      id,
      accountId: person.id,
      projectId: project.id,
      slug: project.slug,
      agent: last.agent,
      externalId,
      verify: { specId: input.specId, criteria: input.criteria.length, captures },
    },
    runtime,
    bridge,
    since,
  );
  active.set(id, session);
  void drive(session, {
    env: agentEnvironment(deps.host.base, environment),
    files: runtime.files(deps.relayUrl),
    dir: verifyDir,
    prompt: '',
    notes: [],
    tools: null,
    blocks: [
      {
        type: 'text',
        text: verifierPrompt(
          input.criteria,
          captures.map((shot) => shot.label),
          input.asked,
          facts,
        ),
      },
      ...captures.flatMap((shot, i) => [
        { type: 'text' as const, text: `Capture ${i + 1}: ${shot.label}` },
        { type: 'image' as const, data: shot.data, mimeType: shot.mimeType },
      ]),
    ],
  }).catch(async (error) => {
    deps.onFailure?.('verify_failed', error);
    await session.finish('failed', { failure: 'agent_error' });
  });
  return { workId: id };
}

/** The journeys of a file, read as it is, else once mended (038). */
function readJourneys(text: string) {
  const asIs = readYaml(text);
  return checkJourneys(asIs.ok ? asIs : readYaml(mendJourneys(text)));
}

/** The pages as they are on staging (spec 024e): the last merged look of each page and device. */
async function stagingLooks(
  deps: WorkDeps,
  projectId: string,
  paths: readonly string[],
): Promise<Map<string, { mime: string; bytes: Buffer }>> {
  if (!paths.length) return new Map();
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ path: string; device: string; mime: string; bytes: Buffer }>(
      `select distinct on (path, device) path, device, mime, bytes from page_looks
       where project_id = $1 and merged_at is not null and path = any($2)
       order by path, device, merged_at desc`,
      [projectId, paths],
    );
    return new Map(
      found.rows.map((r) => [`${r.path} ${r.device}`, { mime: r.mime, bytes: r.bytes }]),
    );
  });
}

/** The verifier's page captures of a spec, kept until it reaches staging or is abandoned (024e). */
async function keepLooks(
  deps: WorkDeps,
  owner: { projectId: string; accountId: string; specId: string },
  looks: readonly { path: string; device: string; mime: string; bytes: Buffer }[],
): Promise<void> {
  await withSystem(deps.db, async (c) => {
    await c.query('delete from page_looks where spec_id = $1 and merged_at is null', [
      owner.specId,
    ]);
    for (const look of looks) {
      if (look.bytes.length > 1_048_576) continue;
      await c.query(
        `insert into page_looks (project_id, account_id, spec_id, path, device, mime, bytes)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          owner.projectId,
          owner.accountId,
          owner.specId,
          look.path,
          look.device,
          look.mime,
          look.bytes,
        ],
      );
    }
  });
}

/**
 * The captures a verdict cites (spec 038c), kept for the person; those of the spec's earlier
 * verifications go. Each criterion comes back with the proofs that were kept, and what they show.
 */
async function keepProofs(
  db: Database,
  verification: { id: string; accountId: string; specId: string },
  read: VerdictReading[] | null,
  captures: readonly Capture[],
): Promise<CriterionVerdict[] | null> {
  const kept = new Map<number, CaptureSource>();
  await withSystem(db, async (c) => {
    await c.query('delete from proofs where spec_id = $1', [verification.specId]);
    for (const n of new Set((read ?? []).flatMap((item) => item.captures))) {
      const capture = captures[n - 1];
      const bytes = Buffer.from(capture?.data ?? '', 'base64');
      if (!capture?.source || !bytes.length || bytes.length > 1_048_576) continue;
      await c.query(
        `insert into proofs (work_id, account_id, spec_id, n, mime, bytes)
         values ($1, $2, $3, $4, $5, $6)`,
        [verification.id, verification.accountId, verification.specId, n, capture.mimeType, bytes],
      );
      kept.set(n, capture.source);
    }
  });
  return (
    read?.map(({ captures: cited, ...item }) => ({
      ...item,
      proofs: cited.flatMap((n) => (kept.has(n) ? [{ n, source: kept.get(n)! }] : [])),
    })) ?? null
  );
}

/** One capture a verdict rests on; another account's is « not found » (spec 038c). */
export async function proofOf(
  db: Database,
  person: Pick<Person, 'id'>,
  workId: string,
  n: number,
): Promise<{ mime: string; bytes: Buffer }> {
  if (!/^[0-9a-f-]{36}$/.test(workId) || !Number.isInteger(n) || n < 1 || n > 1000)
    throw new AppError('not_found', 404);
  const row = await withAccount(db, person.id, async (c) => {
    const found = await c.query<{ mime: string; bytes: Buffer }>(
      'select mime, bytes from proofs where work_id = $1 and n = $2 and account_id = $3',
      [workId, n, person.id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return row;
}

/**
 * A spec reached staging or was abandoned (spec 024e): merged, its last looks become the pages as
 * they are on staging and replace the older ones of the same pages; abandoned, they go.
 */
export async function specLooksClosed(
  deps: Pick<WorkDeps, 'db'>,
  specId: string,
  merged: boolean,
): Promise<void> {
  await withSystem(deps.db, async (c) => {
    if (!merged) {
      await c.query('delete from proofs where spec_id = $1', [specId]);
      await c.query('delete from page_looks where spec_id = $1 and merged_at is null', [specId]);
      return;
    }
    const kept = await c.query<{ project_id: string; path: string; device: string }>(
      `update page_looks set merged_at = now() where spec_id = $1 and merged_at is null
       returning project_id, path, device`,
      [specId],
    );
    for (const look of kept.rows) {
      await c.query(
        `delete from page_looks where project_id = $1 and path = $2 and device = $3
           and merged_at is not null and spec_id <> $4`,
        [look.project_id, look.path, look.device, specId],
      );
    }
  });
}

/**
 * The quality bench's blind judge (spec 024): a separate session of the agent that built the spec,
 * in an empty folder and without tools, receives the bench's prompt and the captures. Its answer
 * goes to `onJudged`. Null when it cannot run now (no sandbox, a work running).
 */
export async function startJudge(
  deps: WorkDeps,
  person: Person,
  input: { slug: string; specId: string; prompt: string; captures: readonly Capture[] },
): Promise<{ workId: string } | null> {
  const project = await findProject(deps.db, person.id, input.slug);
  const last = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ agent: CodingAgent; busy: boolean }>(
      `select w.agent,
         exists (select 1 from works b where b.project_id = $1 and b.state in ('starting', 'running')) as busy
       from works w where w.spec_id = $2 and w.kind = 'build' order by w.created_at desc limit 1`,
      [project.id, input.specId],
    );
    return found.rows[0];
  });
  if (!last || last.busy) return null;
  const runtime = deps.runtimes.find((r) => r.agent === last.agent);
  if (!runtime) return null;
  // An asleep sandbox is woken, as for a work: a separate session never gives up on it silently.
  let sandbox = await sandboxOf(deps, person, input.slug);
  if (sandbox.state !== 'running') {
    sandbox = await openSandbox(deps, person, input.slug).catch(() => sandbox);
  }
  if (sandbox.state !== 'running' || !sandbox.externalId) return null;
  const externalId = sandbox.externalId;
  const bridge = await ensureBridge(deps, project, externalId);
  const judgeDir = `${deps.host.base.home}/judge`;
  await deps.host.run(externalId, `rm -rf ${judgeDir} && mkdir -p ${judgeDir}`, 20_000);
  const { environment } = await agentAccess(deps, person, input.slug, last.agent, externalId);
  const health = await deps.bridge.health(bridge.url);
  const since = health?.seq ?? 0;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, spec_id, kind, duty)
       values ($1, $2, $3, $4, 'starting', $5, $5, $6, 'judge', $7) returning id`,
      [
        project.id,
        person.id,
        last.agent,
        'Judge blind',
        since,
        input.specId,
        JSON.stringify({ judge: { specId: input.specId } } satisfies Duty),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: 'pono',
      kind: 'work.judge_started',
      subject: project.slug,
      data: { work: inserted.rows[0]!.id, captures: input.captures.length },
    });
    return inserted.rows[0]!.id;
  });
  const session = new Session(
    deps,
    {
      id,
      accountId: person.id,
      projectId: project.id,
      slug: project.slug,
      agent: last.agent,
      externalId,
      judge: { specId: input.specId },
    },
    runtime,
    bridge,
    since,
  );
  active.set(id, session);
  void drive(session, {
    env: agentEnvironment(deps.host.base, environment),
    files: runtime.files(deps.relayUrl),
    dir: judgeDir,
    prompt: '',
    notes: [],
    tools: null,
    blocks: [
      { type: 'text', text: input.prompt },
      ...input.captures.flatMap((shot) => [
        { type: 'text' as const, text: `Capture: ${shot.label}` },
        { type: 'image' as const, data: shot.data, mimeType: shot.mimeType },
      ]),
    ],
  }).catch(async (error) => {
    deps.onFailure?.('judge_failed', error);
    await session.finish('failed', { failure: 'agent_error' });
  });
  return { workId: id };
}

/**
 * The review of a spec now on staging (spec 019): a separate session of the person's agent, in an
 * empty folder and without tools, reads the spec, the verifier's words and the project's files on
 * staging, then answers the method's review points. Null when it cannot run now (never blocks).
 */
interface ReviewInput {
  slug: string;
  specId: string;
  spec: { number: string; title: string; request: string; criteria: readonly string[] };
  verdict: string | null;
  words?: readonly string[];
  /** The project's other specs not on staging yet (spec 038). */
  open?: readonly string[];
  /** Those the person dropped (spec 076). */
  dropped?: readonly string[];
  fallback?: boolean;
  /** False: the review only, nothing proposed (spec 035). */
  propose?: boolean;
}

export async function startReview(
  deps: WorkDeps,
  person: Person,
  input: ReviewInput,
): Promise<{ workId: string } | null> {
  const changes = deps.changes;
  if (!changes) return null;
  const project = await findProject(deps.db, person.id, input.slug);
  return oneAtATime(project.id, () => launchReview(deps, changes, person, project, input));
}

async function launchReview(
  deps: WorkDeps,
  changes: NonNullable<WorkDeps['changes']>,
  person: Person,
  project: Project,
  input: ReviewInput,
): Promise<{ workId: string } | null> {
  const last = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ agent: CodingAgent; busy: boolean }>(
      `select w.agent,
         exists (select 1 from works b where b.project_id = $1 and b.state in ('starting', 'running')) as busy
       from works w where w.spec_id = $2 and w.kind = 'build' order by w.created_at desc limit 1`,
      [project.id, input.specId],
    );
    return found.rows[0];
  });
  if (!last || last.busy) return null;
  // The builder's agent, unless it is at its limit and another one is free (spec 037).
  if (input.fallback !== false) last.agent = await ableAgent(deps, person.id, last.agent);
  const runtime = deps.runtimes.find((r) => r.agent === last.agent);
  if (!runtime) return null;
  // An asleep sandbox is woken, as for a work: a separate session never gives up on it silently.
  let sandbox = await sandboxOf(deps, person, input.slug);
  if (sandbox.state !== 'running') {
    sandbox = await openSandbox(deps, person, input.slug).catch(() => sandbox);
  }
  if (sandbox.state !== 'running' || !sandbox.externalId) return null;
  const externalId = sandbox.externalId;
  const { fullName } = await resourcesOf(deps.db, project.id);
  if (!fullName) return null;
  const { token } = await changes.code.repositoryToken(fullName);
  const mirror = await refreshMirror({ ...changes, host: deps.host }, fullName, token);
  const files = await filesAt(mirror, STAGING, [
    PLAN_FILES.brief,
    PLAN_FILES.plan,
    PLAN_FILES.method,
    PLAN_FILES.decisions,
    PLAN_FILES.learnings,
  ]);
  const method = effectiveMethod(files[PLAN_FILES.method]?.trim() || null).review;
  const next = reviewNext(method.next, input.propose);
  const bridge = await ensureBridge(deps, project, externalId);
  const reviewDir = `${deps.host.base.home}/review`;
  await deps.host.run(externalId, `rm -rf ${reviewDir} && mkdir -p ${reviewDir}`, 20_000);
  const { environment } = await agentAccess(deps, person, input.slug, last.agent, externalId);
  const health = await deps.bridge.health(bridge.url);
  const since = health?.seq ?? 0;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, spec_id, kind, duty)
       values ($1, $2, $3, $4, 'starting', $5, $5, $6, 'review', $7) returning id`,
      [
        project.id,
        person.id,
        last.agent,
        'Review the spec',
        since,
        input.specId,
        JSON.stringify({
          review: { specId: input.specId, propose: next === 'propose' },
        } satisfies Duty),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: 'pono',
      kind: 'work.review_started',
      subject: project.slug,
      data: { work: inserted.rows[0]!.id },
    });
    return inserted.rows[0]!.id;
  });
  const session = new Session(
    deps,
    {
      id,
      accountId: person.id,
      projectId: project.id,
      slug: project.slug,
      agent: last.agent,
      externalId,
      review: { specId: input.specId, propose: next === 'propose' },
    },
    runtime,
    bridge,
    since,
  );
  active.set(id, session);
  void drive(session, {
    env: agentEnvironment(deps.host.base, environment),
    files: runtime.files(deps.relayUrl),
    dir: reviewDir,
    prompt: '',
    notes: [],
    tools: null,
    blocks: [
      {
        type: 'text',
        text: reviewerPrompt({
          spec: input.spec,
          verdict: input.verdict,
          words: input.words ?? [],
          open: input.open ?? [],
          dropped: input.dropped ?? [],
          points: method.points,
          next,
          files,
        }),
      },
    ],
  }).catch(async (error) => {
    deps.onFailure?.('review_failed', error);
    await session.finish('failed', { failure: 'agent_error' });
  });
  return { workId: id };
}

/**
 * What the package manager says of the known weaknesses of what the application ships: the raw
 * answer, or null. Asked from the project's folder, with the lockfile's own manager.
 */
const AUDIT = [
  'if [ -f pnpm-lock.yaml ]; then $(command -v pnpm || echo corepack pnpm) audit --prod --json 2>/dev/null;',
  'elif [ -f package-lock.json ]; then npm audit --omit=dev --json 2>/dev/null;',
  // Without a single dependency there is nothing to know.
  `elif [ ! -f package.json ]; then echo '{"vulnerabilities":{}}';`,
  'fi | head -c 400000',
].join(' ');

/**
 * One check of a delivered spec in a session of its own (spec 050): in an empty folder, without
 * tools, it reads the change as the code host tells it, and answers. `prompt` writes what it reads.
 * Null when it cannot run now (no sandbox, a work running, no code host).
 */
export async function startStep(
  deps: WorkDeps,
  person: Person,
  input: StepInput,
): Promise<{ workId: string; dependencies: string | null } | null> {
  const project = await findProject(deps.db, person.id, input.slug);
  return oneAtATime(project.id, () => launchStep(deps, person, project, input));
}

interface StepInput {
  slug: string;
  specId: string;
  step: string;
  prNumber: number;
  /** Whether it needs the known weaknesses of the packages. */
  dependencies: boolean;
  /** Whether it needs the project around the change. */
  project: boolean;
  fallback: boolean;
  prompt: (
    material: PullFiles & { dependencies: string | null; project: ProjectReads | null },
  ) => string;
}
interface ProjectReads {
  paths: string[];
  rules: string | null;
  texts: Record<string, string | null>;
}

const READ_WHOLE = 40;

/** The branch as Pono's own copy holds it: every path, the project's rules, the changed files. */
async function projectAt(
  deps: WorkDeps,
  projectId: string,
  branch: string | null,
  { files }: PullFiles,
): Promise<ProjectReads | null> {
  const { changes } = deps;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName || !branch) return null;
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const mirror = await refreshMirror({ ...changes, host: deps.host }, fullName, token);
    const { [GUIDE]: rules = null, ...texts } = await filesAt(mirror, branch, [
      GUIDE,
      ...files
        .filter((f) => f.state !== 'added' && f.state !== 'removed' && f.patch !== null)
        .slice(0, READ_WHOLE)
        .map((f) => f.path),
    ]);
    return { paths: await pathsAt(mirror, branch), rules, texts };
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}
const GUIDE = 'AGENTS.md';

async function launchStep(
  deps: WorkDeps,
  person: Person,
  project: Project,
  input: StepInput,
): Promise<{ workId: string; dependencies: string | null } | null> {
  const last = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{
      agent: CodingAgent;
      busy: boolean;
      branch: string | null;
    }>(
      `select w.agent, w.branch,
         exists (select 1 from works b where b.project_id = $1 and b.state in ('starting', 'running')) as busy
       from works w where w.spec_id = $2 and w.kind = 'build' order by w.created_at desc limit 1`,
      [project.id, input.specId],
    );
    return found.rows[0];
  });
  if (!last || last.busy) return null;
  // The builder's agent, unless it is at its limit and another one is free (spec 037).
  if (input.fallback) last.agent = await ableAgent(deps, person.id, last.agent);
  const runtime = deps.runtimes.find((r) => r.agent === last.agent);
  if (!runtime) return null;
  // The delivery has just moved the pull request: what was read a moment ago is not it.
  filesCache.delete(`${project.id}#${input.prNumber}`);
  const changed = await pullRequestFiles(deps, project.id, input.prNumber);
  let sandbox = await sandboxOf(deps, person, input.slug);
  if (sandbox.state !== 'running') {
    sandbox = await openSandbox(deps, person, input.slug).catch(() => sandbox);
  }
  if (sandbox.state !== 'running' || !sandbox.externalId) return null;
  const externalId = sandbox.externalId;
  let dependencies: string | null = null;
  if (input.dependencies) {
    // Another spec was built or shown since: this one's code comes back first (038).
    if (last.branch)
      await folderOn(deps, person, project, { externalId, network: sandbox.network }, last.branch);
    const dir = workDir(deps.host.base.home, project.slug);
    dependencies = await deps.host.run(externalId, `cd ${dir} && ${AUDIT}`, 90_000).then(
      (said) => said.stdout.trim() || null,
      () => null,
    );
  }
  const around = input.project
    ? await projectAt(deps, project.id, last.branch, changed).catch(() => null)
    : null;
  const bridge = await ensureBridge(deps, project, externalId);
  const stepDir = `${deps.host.base.home}/step`;
  await deps.host.run(externalId, `rm -rf ${stepDir} && mkdir -p ${stepDir}`, 20_000);
  const { environment } = await agentAccess(deps, person, input.slug, last.agent, externalId);
  const health = await deps.bridge.health(bridge.url);
  const since = health?.seq ?? 0;
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, spec_id, kind, duty)
       values ($1, $2, $3, $4, 'starting', $5, $5, $6, 'step', $7) returning id`,
      [
        project.id,
        person.id,
        last.agent,
        `Check: ${input.step}`,
        since,
        input.specId,
        JSON.stringify({ step: { specId: input.specId, step: input.step } } satisfies Duty),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: 'pono',
      kind: 'work.step_started',
      subject: project.slug,
      data: { work: inserted.rows[0]!.id, step: input.step, files: changed.files.length },
    });
    return inserted.rows[0]!.id;
  });
  const session = new Session(
    deps,
    {
      id,
      accountId: person.id,
      projectId: project.id,
      slug: project.slug,
      agent: last.agent,
      externalId,
      step: { specId: input.specId, step: input.step },
    },
    runtime,
    bridge,
    since,
  );
  active.set(id, session);
  void drive(session, {
    env: agentEnvironment(deps.host.base, environment),
    files: runtime.files(deps.relayUrl),
    dir: stepDir,
    prompt: '',
    notes: [],
    tools: null,
    blocks: [{ type: 'text', text: input.prompt({ ...changed, dependencies, project: around }) }],
  }).catch(async (error) => {
    deps.onFailure?.('step_failed', error);
    await session.finish('failed', { failure: 'agent_error' });
  });
  return { workId: id, dependencies };
}

/**
 * One short reading for the person (spec 073), in an empty folder: a sentence to understand, or what
 * is new at one server they linked, which it can only read. It delivers nothing; its answer goes to
 * `onAsked`. What stops it is thrown with its code: the caller keeps the sentence and tries later.
 */
export async function startAsk(
  deps: WorkDeps,
  person: Person,
  slug: string,
  input: { ref: string; prompt: string; reads?: string },
): Promise<{ workId: string }> {
  const project = await findProject(deps.db, person.id, slug);
  return oneAtATime(project.id, async () => {
    if (await projectBusy(deps, project.id)) throw new AppError('work_busy', 409);
    const [agent] = await launchableAgents(deps, person.id);
    const runtime = deps.runtimes.find((r) => r.agent === agent);
    if (!agent || !runtime) throw new AppError('agent_not_connected', 409);
    let sandbox = await sandboxOf(deps, person, slug);
    if (sandbox.state !== 'running') sandbox = await openSandbox(deps, person, slug);
    if (sandbox.state !== 'running' || !sandbox.externalId)
      throw new AppError(sandbox.failure ?? 'sandbox_not_running', 409);
    const { externalId } = sandbox;
    const bridge = await ensureBridge(deps, project, externalId);
    await installAgent(deps, externalId, runtime);
    const dir = `${deps.host.base.home}/ask`;
    await deps.host.run(externalId, `rm -rf ${dir} && mkdir -p ${dir}`, 20_000);
    const { pass, environment } = await agentAccess(deps, person, slug, agent, externalId);
    const since = (await deps.bridge.health(bridge.url))?.seq ?? 0;
    const ask = { ref: input.ref, ...(input.reads ? { reads: input.reads } : {}) };
    const id = await withAccount(deps.db, person.id, async (c) => {
      const inserted = await c.query<{ id: string }>(
        `insert into works (project_id, account_id, agent, request, state, base_seq, last_seq, kind, duty)
         values ($1, $2, $3, 'Read an instruction', 'starting', $4, $4, 'ask', $5) returning id`,
        [project.id, person.id, agent, since, JSON.stringify({ ask } satisfies Duty)],
      );
      await recordJournal(c, {
        accountId: person.id,
        actor: 'pono',
        kind: 'work.ask_started',
        subject: slug,
        data: { work: inserted.rows[0]!.id },
      });
      return inserted.rows[0]!.id;
    });
    const session = new Session(
      deps,
      { id, accountId: person.id, projectId: project.id, slug, agent, externalId, ask },
      runtime,
      bridge,
      since,
    );
    active.set(id, session);
    void drive(session, {
      env: agentEnvironment(deps.host.base, environment),
      files: runtime.files(deps.relayUrl),
      dir,
      prompt: '',
      notes: [],
      tools: input.reads ? { url: deps.relayUrl.replace(/\/model\/?$/, '/mcp'), pass } : null,
      blocks: [{ type: 'text', text: input.prompt }],
    }).catch(async (error) => {
      deps.onFailure?.('ask_failed', error);
      await session.finish('failed', { failure: 'agent_error' });
    });
    return { workId: id };
  });
}

/** What the session at work in a project was asked to read, and nothing else is open to it then. */
export const askAtWork = (projectId: string): { reads?: string } | null =>
  [...active.values()].find((s) => s.work.projectId === projectId && s.work.ask)?.work.ask ?? null;

/** How many times the method of a branch lets a failed check go back to the agent (specs 018, 050). */
export async function correctionsAllowed(
  deps: WorkDeps,
  projectId: string,
  branch: string,
): Promise<number> {
  const byDefault = correctionsOf(effectiveMethod(null).quality);
  const { fullName } = await resourcesOf(deps.db, projectId);
  if (!deps.changes || !fullName) return byDefault;
  const { token } = await deps.changes.code.repositoryToken(fullName);
  try {
    const mirror = await refreshMirror({ ...deps.changes, host: deps.host }, fullName, token);
    return correctionsOf(
      effectiveMethod((await filesAt(mirror, branch, [PLAN_FILES.method]))[PLAN_FILES.method])
        .quality,
    );
  } finally {
    await deps.changes.code.revoke(token).catch(() => undefined);
  }
}

/**
 * A branch's checks ended red (spec 018, webhook): the names of the red checks and the number of
 * retries the branch's method allows go to the specs, which decide whether the agent resumes.
 */
export async function checksFailed(
  deps: WorkDeps,
  event: { fullName: string; branch: string; prNumber: number | null },
): Promise<void> {
  const changes = deps.changes;
  if (!changes || !deps.onChecksFailed || !BRANCH_PATTERN.test(event.branch)) return;
  const { token } = await changes.code.repositoryToken(event.fullName);
  let failed: string[] = [];
  let retries = correctionsOf(effectiveMethod(null).quality);
  try {
    if (event.prNumber) {
      const read = await changes.code.checks(token, event.fullName, event.prNumber);
      // The host ran nothing: the code is not the cause, no agent starts for it.
      if (read.state === 'not_started') return;
      failed = read.failed ?? [];
    }
    const mirror = await refreshMirror({ ...changes, host: deps.host }, event.fullName, token);
    retries = correctionsOf(
      effectiveMethod((await filesAt(mirror, event.branch, [PLAN_FILES.method]))[PLAN_FILES.method])
        .quality,
    );
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
  await deps.onChecksFailed({ fullName: event.fullName, branch: event.branch, failed, retries });
}

/** Stops the agent of a running work; the work ends « stopped » when the agent confirms, or at once while it starts. */
export async function cancelWork(deps: WorkDeps, person: Person, id: string): Promise<Work> {
  const work = await workOf(deps, person, id);
  const session = active.get(id);
  if (!session || !LIVE_STATES.includes(work.state)) throw new AppError('work_not_running', 409);
  session.personStopped = true;
  const sessionId = await withSystem(deps.db, async (c) => {
    const result = await c.query<{ session_id: string | null }>(
      'select session_id from works where id = $1',
      [id],
    );
    return result.rows[0]?.session_id ?? null;
  });
  if (sessionId) session.notify('session/cancel', { sessionId });
  // Nothing to cancel yet: the agent has not answered, the work ends here.
  else await session.finish('stopped', {});
  return work;
}

/** Called by the relay when the provider says the quota is spent or the connection refused. */
export async function refuseWorks(
  deps: WorkDeps,
  target: { accountId: string; projectId: string; agent: CodingAgent },
  refusal: ModelRefusal,
) {
  for (const session of active.values()) {
    if (session.work.projectId !== target.projectId || session.work.agent !== target.agent)
      continue;
    if (session.refusal) continue;
    session.refusal = refusal;
    const sessionId = await withSystem(deps.db, async (c) => {
      const result = await c.query<{ session_id: string | null }>(
        'select session_id from works where id = $1',
        [session.work.id],
      );
      return result.rows[0]?.session_id ?? null;
    });
    if (sessionId) session.notify('session/cancel', { sessionId });
  }
}

/** At start: works left running are reattached from their last number, or marked interrupted. */
export async function resumeWorks(
  deps: WorkDeps,
): Promise<{ reattached: number; interrupted: number }> {
  const rows = await withSystem(deps.db, async (c) => {
    const result = await c.query<{
      id: string;
      account_id: string;
      project_id: string;
      slug: string;
      agent: CodingAgent;
      request: string;
      last_seq: number;
      prompt_rpc_id: number | null;
      bridge_url: string | null;
      bridge_sealed: string | null;
      duty: Duty | null;
    }>(
      `select w.id, w.account_id, w.project_id, p.slug, w.agent, w.request, w.last_seq, w.prompt_rpc_id, w.duty,
              s.bridge_url, s.bridge_sealed
       from works w join projects p on p.id = w.project_id
       left join sandboxes s on s.project_id = w.project_id
       where w.state in ('starting', 'running')`,
    );
    return result.rows;
  });
  let reattached = 0;
  let interrupted = 0;
  for (const found of rows) {
    // bigint columns come back as text
    const row = {
      ...found,
      last_seq: Number(found.last_seq),
      prompt_rpc_id: found.prompt_rpc_id === null ? null : Number(found.prompt_rpc_id),
    };
    if (active.has(row.id)) continue;
    const runtime = deps.runtimes.find((r) => r.agent === row.agent);
    const health = row.bridge_url ? await deps.bridge.health(row.bridge_url) : null;
    const work = {
      id: row.id,
      accountId: row.account_id,
      projectId: row.project_id,
      slug: row.slug,
      agent: row.agent,
      language: languageOf(row.request),
      ...row.duty,
    };
    if (
      !runtime ||
      !row.bridge_url ||
      !row.bridge_sealed ||
      !health ||
      !health.agent ||
      row.prompt_rpc_id === null
    ) {
      const lost = new Session(
        deps,
        work,
        runtime ?? deps.runtimes[0]!,
        { url: '', key: '' },
        row.last_seq,
      );
      await lost.finish('interrupted', { failure: health ? 'agent_lost' : 'sandbox_unreachable' });
      interrupted += 1;
      continue;
    }
    const key = deps.vault.open(row.bridge_sealed, bridgeContext(row.project_id));
    const session = new Session(deps, work, runtime, { url: row.bridge_url, key }, row.last_seq);
    session.promptId = row.prompt_rpc_id;
    session.pending.set(row.prompt_rpc_id, { resolve: () => undefined, reject: () => undefined });
    session.items = (await itemsOf(deps.db, row.id)).map((i) => i.item);
    active.set(row.id, session);
    try {
      await session.connect();
      session.watch();
      reattached += 1;
    } catch {
      await session.finish('interrupted', { failure: 'sandbox_unreachable' });
      interrupted += 1;
    }
  }
  return { reattached, interrupted };
}

/** Ends every live work of a project (its sandbox is stopped). */
export async function interruptProjectWorks(db: Database, projectId: string, failure: string) {
  for (const session of [...active.values()]) {
    if (session.work.projectId === projectId) await session.finish('interrupted', { failure });
  }
  await withSystem(db, (c) =>
    c.query(
      `update works set state = 'interrupted', failure = $2, ended_at = now()
       where project_id = $1 and state in ('starting', 'running')`,
      [projectId, failure],
    ),
  );
}

async function itemsOf(db: Database, id: string): Promise<WorkItem[]> {
  return withSystem(db, async (c) => {
    const result = await c.query<{ seq: number; at: Date; item: FeedItem }>(
      'select seq, at, item from work_events where work_id = $1 order by seq',
      [id],
    );
    return result.rows.map((row) => ({ ...row, seq: Number(row.seq) }));
  });
}

export async function listWorks(
  deps: Pick<WorkDeps, 'db'>,
  person: Person,
  slug: string,
): Promise<Work[]> {
  const project = await findProject(deps.db, person.id, slug);
  return withAccount(deps.db, person.id, async (c) => {
    const result = await c.query<WorkRow>(
      `select ${WORK_COLUMNS} from works w join projects p on p.id = w.project_id
       where w.account_id = $1 and w.project_id = $2 and w.kind = 'build'
       order by w.created_at desc limit 50`,
      [person.id, project.id],
    );
    return result.rows.map(toWork);
  });
}

/** One of the person's works; another account's is « not found ». */
export async function workOf(
  deps: Pick<WorkDeps, 'db'>,
  person: Person,
  id: string,
): Promise<Work> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const result = await c.query<WorkRow>(
      `select ${WORK_COLUMNS} from works w join projects p on p.id = w.project_id
       where w.id = $1 and w.account_id = $2`,
      [id, person.id],
    );
    return result.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return toWork(row);
}

export async function workItems(
  deps: Pick<WorkDeps, 'db'>,
  person: Person,
  id: string,
): Promise<WorkItem[]> {
  await workOf(deps, person, id);
  return itemsOf(deps.db, id);
}

/** Live updates of a running work; returns the function that stops listening. */
export function followWork(id: string, listener: Listener): () => void {
  const session = active.get(id);
  if (!session) return () => undefined;
  session.listeners.add(listener);
  return () => session.listeners.delete(listener);
}

/** For tests: drops every live session of this process. */
export function forgetSessions() {
  for (const session of active.values()) {
    session.closed = true;
    session.link?.close();
  }
  active.clear();
}

/** Merges a pull request of the project's repository with a one-hour token (spec 009, gate 1). */
export async function mergePullRequest(
  deps: WorkDeps,
  projectId: string,
  number: number,
): Promise<{ merged: true } | { merged: false; reason: string }> {
  const changes = deps.changes;
  if (!changes) return { merged: false, reason: 'code_host_unconfigured' };
  const { fullName } = await resourcesOf(deps.db, projectId);
  if (!fullName) return { merged: false, reason: 'no_repository' };
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    return await changes.code.merge(token, fullName, number);
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

/** The branch a new spec gets: the next number after the repository's and Pono's own. */
export async function nextSpecBranch(
  deps: WorkDeps,
  projectId: string,
  request: string,
  taken: readonly string[] = [],
): Promise<string> {
  const used = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ branch: string }>(
      'select distinct branch from works where project_id = $1 and branch is not null',
      [projectId],
    );
    return found.rows.map((row) => row.branch);
  });
  let names: string[] = [];
  const { fullName } = deps.changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (deps.changes && fullName) {
    const { token } = await deps.changes.code.repositoryToken(fullName);
    try {
      names = await namesIn(
        await refreshMirror({ ...deps.changes, host: deps.host }, fullName, token),
      );
    } finally {
      await deps.changes.code.revoke(token).catch(() => undefined);
    }
  }
  return nextBranch([...names, ...used, ...taken], request);
}

type LimitDeps = Pick<WorkDeps, 'db' | 'runtimes' | 'included'> & Partial<Pick<WorkDeps, 'vault'>>;

/**
 * Agents this person can launch (connected, and run by this server), each with the date its usage
 * limit lifts when its last work waits for one not lifted yet (specs 024e and 037).
 */
export async function agentLimits(
  deps: LimitDeps,
  accountId: string,
): Promise<{ agent: CodingAgent; until: Date | null }[]> {
  if (deps.vault) await learnEnds(deps.db, deps.vault, accountId);
  const run = new Set(deps.runtimes.map((r) => r.agent));
  // Linked for the whole account by a pasted secret, or signed in to in a project (spec 063).
  const signedIn = await signedInAgents(deps.db, accountId);
  const agents: CodingAgent[] = (await agentStatuses(deps.db, accountId))
    .filter((s) => (isUsable(s) || signedIn.includes(s.agent)) && run.has(s.agent))
    .map((s) => s.agent);
  // Always last: the person's own agents come first (spec 064).
  if (includes(deps) && (await trialLeft(deps, accountId)) > 0) agents.push(INCLUDED_AGENT);
  const limited = await withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      agent: CodingAgent;
      state: string;
      resets_at: Date | null;
    }>(
      `select distinct on (agent) agent, state, resets_at from works
       where account_id = $1 order by agent, created_at desc`,
      [accountId],
    );
    return new Map(
      found.rows
        .filter((w) => w.state === 'waiting_quota' && w.resets_at && w.resets_at > new Date())
        .map((w) => [w.agent, w.resets_at]),
    );
  });
  return agents.map((agent) => ({ agent, until: limited.get(agent) ?? null }));
}

/** That agent, or another connected one when it is at its limit and the other is not (spec 037). */
export async function ableAgent(
  deps: LimitDeps,
  accountId: string,
  agent: CodingAgent,
): Promise<CodingAgent> {
  const linked = await agentLimits(deps, accountId);
  const own = linked.find((l) => l.agent === agent);
  // The trial never takes over from the person's own agent (spec 064).
  const others = linked.filter((l) => !isIncluded(l.agent));
  const limits = own && !isIncluded(own.agent) ? others : linked;
  // No longer linked (a subscription that ended): one that is (spec 025).
  if (own ? !own.until : !limits.length) return agent;
  return limits.find((l) => l.until === null)?.agent ?? own?.agent ?? limits[0]!.agent;
}

/**
 * The same agents, those at their usage limit last (spec 024e): a spec without a named agent goes
 * to one that can work now; named, a limited one is still allowed.
 */
export async function launchableAgents(deps: LimitDeps, accountId: string): Promise<CodingAgent[]> {
  const agents = await agentLimits(deps, accountId);
  const own = agents.filter((a) => !isIncluded(a.agent));
  return [
    ...own.filter((a) => !a.until),
    ...own.filter((a) => a.until),
    ...agents.filter((a) => isIncluded(a.agent)),
  ].map((a) => a.agent);
}

/** Whether an agent works on the project right now. */
export async function projectBusy(deps: Pick<WorkDeps, 'db'>, projectId: string): Promise<boolean> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query(
      "select 1 from works where project_id = $1 and state in ('starting', 'running')",
      [projectId],
    );
    return Boolean(found.rowCount);
  });
}

/**
 * The project's plan files, read on Pono's copy of its repository when someone asks (spec 014):
 * `staging` when it exists, else `main`. Null when the project has no repository yet.
 */
export async function projectFiles(deps: WorkDeps, projectId: string): Promise<PlanFiles | null> {
  const changes = deps.changes;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName) return null;
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const mirror = await refreshMirror({ ...changes, host: deps.host }, fullName, token);
    const ref = (await namesIn(mirror)).includes('staging') ? 'staging' : 'main';
    return planFiles(ref, await filesAt(mirror, ref, Object.values(PLAN_FILES)));
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

/** The files on staging, for the releases (spec 025); null when the code cannot be read. */
export async function stagingPaths(deps: WorkDeps, projectId: string): Promise<string[] | null> {
  const changes = deps.changes;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName) return null;
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const mirror = await refreshMirror({ ...changes, host: deps.host }, fullName, token);
    return await pathsAt(mirror, 'staging');
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

/** One file of staging (spec 075): null when it is not there, throws when the code cannot be read. */
export async function stagingFile(
  deps: WorkDeps,
  projectId: string,
  path: string,
): Promise<string | null> {
  const changes = deps.changes;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName) throw new AppError('code_unreadable', 503);
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const mirror = await refreshMirror({ ...changes, host: deps.host }, fullName, token);
    return (await filesAt(mirror, 'staging', [path]))[path] ?? null;
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

/** The works of a spec, most recent first. */
export async function worksOfSpec(db: Database, specId: string): Promise<Work[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<WorkRow>(
      `select ${WORK_COLUMNS} from works w join projects p on p.id = w.project_id
       where w.spec_id = $1 and w.kind = 'build' order by w.created_at desc`,
      [specId],
    );
    return found.rows.map(toWork);
  });
}

/**
 * The agent's step, said with Pono's share_progress tool (spec 010): written in the feed through the
 * bridge (one numbering), then photographed. Answered to the agent in one sentence.
 */
export async function shareProgress(projectId: string, message: string): Promise<string> {
  const session = [...active.values()].find((s) => s.work.projectId === projectId && !s.closed);
  if (!session?.link) return 'No work is running for this project: nothing was shown.';
  session.link.send({ type: 'note', key: randomUUID(), text: message.slice(0, 500) });
  return 'Shown to the person, with a capture of the application as it is now.';
}

/**
 * The agent looks at its own application (spec 018, Pono's look tool): one page, desktop or phone.
 * Only the project's running work may look, and only at a path of its application.
 */
export async function lookAt(
  projectId: string,
  input: { path?: unknown; device?: unknown },
): Promise<{ text: string; image?: { data: string; mimeType: string } }> {
  const session = [...active.values()].find((s) => s.work.projectId === projectId && !s.closed);
  if (!session?.work.externalId) return { text: 'No work is running for this project.' };
  const path = typeof input.path === 'string' && input.path ? input.path : '/';
  if (!isPagePath(path))
    return {
      text: `« ${path.slice(0, 80)} » is not a path of the application (such as / or /about).`,
    };
  const phone = input.device === 'phone';
  const shot = await photograph(session.deps, {
    externalId: session.work.externalId,
    dir: workDir(session.deps.host.base.home, session.work.slug),
    path,
    ...(session.work.language ? { language: session.work.language } : {}),
    ...(phone ? { width: PHONE_WIDTH } : {}),
  }).catch(() => null);
  if (!shot) {
    const log = await previewLog(session.deps, session.work.externalId);
    return {
      text: `Pono started the application and it does not answer.${log ? ` Its last lines:\n${log}` : ''}\nFix the cause, then look again.`,
    };
  }
  // Kept for the separate verifier: it will look at the pages the agent looked at.
  await withSystem(session.deps.db, (c) =>
    c.query(
      `update works set pages = array_append(pages, $2)
       where id = $1 and not ($2 = any(pages)) and cardinality(pages) < 12`,
      [session.work.id, path],
    ),
  ).catch(() => undefined);
  return {
    text: `${path} on ${phone ? `a phone (${PHONE_WIDTH} px)` : 'a desktop'}, HTTP ${shot.status}.`,
    image: { data: shot.bytes.toString('base64'), mimeType: shot.mime },
  };
}

/** The keys of the captures already taken for a work. */
export async function captureKeys(db: Database, workId: string): Promise<string[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ key: string }>(
      'select key from captures where work_id = $1 order by created_at',
      [workId],
    );
    return found.rows.map((row) => row.key);
  });
}

/** The latest capture of each of the person's projects, without its bytes (spec 038b). */
export async function latestShots(
  db: Database,
  person: Pick<Person, 'id'>,
): Promise<{ slug: string; workId: string; key: string; at: Date }[]> {
  return withAccount(db, person.id, async (c) => {
    const found = await c.query<{ slug: string; work_id: string; key: string; created_at: Date }>(
      `select distinct on (p.id) p.slug, c.work_id, c.key, c.created_at
       from captures c join works w on w.id = c.work_id join projects p on p.id = w.project_id
       where c.account_id = $1 order by p.id, c.created_at desc`,
      [person.id],
    );
    return found.rows.map((r) => ({
      slug: r.slug,
      workId: r.work_id,
      key: r.key,
      at: r.created_at,
    }));
  });
}

/** One capture of the person's work; another account's is « not found ». */
export async function captureOf(
  db: Database,
  person: Person,
  workId: string,
  key: string,
): Promise<{ mime: string; bytes: Buffer }> {
  await workOf({ db }, person, workId);
  const row = await withAccount(db, person.id, async (c) => {
    const found = await c.query<{ mime: string; bytes: Buffer }>(
      'select mime, bytes from captures where work_id = $1 and key = $2 and account_id = $3',
      [workId, key, person.id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return row;
}

type Checks = {
  state: 'none' | 'pending' | 'success' | 'failure' | 'not_started';
  url: string | null;
};
type PullFiles = Awaited<ReturnType<NonNullable<WorkDeps['changes']>['code']['files']>>;
const filesCache = new Map<string, { at: number; value: PullFiles }>();
const checkCache = new Map<string, { at: number; value: Checks }>();

/**
 * The state of a pull request's checks, read at the code host when someone looks (spec 010), kept
 * one minute: never read on a timer.
 */
export async function pullRequestChecks(
  deps: WorkDeps,
  projectId: string,
  number: number,
): Promise<Checks> {
  const key = `${projectId}#${number}`;
  const cached = checkCache.get(key);
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const changes = deps.changes;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName) return { state: 'none', url: null };
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const value = await changes.code.checks(token, fullName, number);
    checkCache.set(key, { at: Date.now(), value });
    return value;
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

/** The files a pull request changes, read when someone opens them (spec 053), kept a minute. */
export async function pullRequestFiles(
  deps: WorkDeps,
  projectId: string,
  number: number,
): Promise<PullFiles> {
  const key = `${projectId}#${number}`;
  const cached = filesCache.get(key);
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const changes = deps.changes;
  const { fullName } = changes ? await resourcesOf(deps.db, projectId) : { fullName: null };
  if (!changes || !fullName) return { files: [], more: false };
  const { token } = await changes.code.repositoryToken(fullName);
  try {
    const value = await changes.code.files(token, fullName, number);
    for (const [old, { at }] of filesCache) if (Date.now() - at >= 60_000) filesCache.delete(old);
    filesCache.set(key, { at: Date.now(), value });
    return value;
  } finally {
    await changes.code.revoke(token).catch(() => undefined);
  }
}

// The agent's images (spec 018b). Pono fetches, reduces and writes them into the work's folder:
// the sandbox reaches no image service. Each answer is a sentence when something is refused.

async function imageScope(session: Session): Promise<AgentScope> {
  const row = await withSystem(session.deps.db, async (c) => {
    const found = await c.query<{ image_sources: string[] | null }>(
      'select image_sources from works where id = $1',
      [session.work.id],
    );
    return found.rows[0];
  });
  const sources = (row?.image_sources ?? [...IMAGE_SOURCES]).filter((s): s is ImageSource =>
    (IMAGE_SOURCES as readonly string[]).includes(s),
  );
  return { projectId: session.work.projectId, accountId: session.work.accountId, sources };
}

const runningSession = (projectId: string) =>
  [...active.values()].find((s) => s.work.projectId === projectId && !s.closed && !s.work.verify);

/** Writes bytes at a path of the sandbox, in pieces small enough for one command each. */
async function writeInSandbox(
  deps: WorkDeps,
  externalId: string,
  target: string,
  bytes: Buffer,
): Promise<void> {
  const encoded = bytes.toString('base64');
  const temp = `${target}.pono-part`;
  const dir = target.slice(0, target.lastIndexOf('/'));
  const first = await deps.host.run(externalId, `mkdir -p '${dir}' && : > '${temp}' && echo ok`);
  if (!first.stdout.includes('ok')) throw new Error('write_failed');
  for (let at = 0; at < encoded.length; at += 60_000) {
    await deps.host.run(externalId, `printf %s '${encoded.slice(at, at + 60_000)}' >> '${temp}'`);
  }
  const done = await deps.host.run(
    externalId,
    `base64 -d '${temp}' > '${target}' && rm -f '${temp}' && echo ok`,
  );
  if (!done.stdout.includes('ok')) throw new Error('write_failed');
}

/** find_images: candidates with their previews (C4). */
export async function findImagesFor(
  projectId: string,
  input: { source?: unknown; query?: unknown; count?: unknown },
): Promise<{ text: string; images: { data: string; mimeType: string }[] }> {
  const session = runningSession(projectId);
  if (!session?.deps.images) return { text: 'No work is running for this project.', images: [] };
  const found = await findImages(session.deps.images, await imageScope(session), {
    source: String(input.source ?? ''),
    query: String(input.query ?? ''),
    count: Number(input.count) || 4,
  });
  if (!found.ok) return { text: found.text, images: [] };
  const lines = found.candidates.map(
    (c, i) =>
      `${i + 1}. id ${c.id}: « ${c.title} »${c.creator ? ` by ${c.creator}` : ''}, ${c.width}×${c.height}${c.licence ? `, ${c.licence}` : ''}.`,
  );
  return {
    text: [
      `${found.candidates.length} image(s), previews below in the same order:`,
      ...lines,
      'Place one with place_image (its id and a path in the repository, such as public/images/hero.jpg).',
    ].join('\n'),
    images: found.previews.map((p) => ({ data: p.bytes.toString('base64'), mimeType: p.mime })),
  };
}

async function placeTaken(
  session: Session,
  scope: AgentScope,
  path: string,
  taken: Taken,
): Promise<string> {
  if (!taken.ok) return taken.text;
  const dir = workDir(session.deps.host.base.home, session.work.slug);
  const externalId = session.work.externalId!;
  await writeInSandbox(session.deps, externalId, `${dir}/${path}`, taken.image.bytes);
  const credits = await session.deps.host.run(
    externalId,
    `cat '${dir}/${CREDITS_FILE}' 2>/dev/null`,
  );
  const line = creditLine(path, taken.credit);
  await writeInSandbox(
    session.deps,
    externalId,
    `${dir}/${CREDITS_FILE}`,
    Buffer.from(withCredit(credits.exitCode === 0 ? credits.stdout : null, path, line)),
  );
  await recordImageUse(session.deps.db, scope, { source: taken.credit.source, path });
  const visible =
    taken.credit.source === 'library' && needsVisibleCredit(taken.credit.licenceCode)
      ? ` Its licence asks for a visible credit: show « ${taken.credit.title}${taken.credit.creator ? ` by ${taken.credit.creator}` : ''}, ${taken.credit.licence} » on the site.`
      : '';
  return `Written at ${path} (${taken.image.width}×${taken.image.height}), credit added to ${CREDITS_FILE}. Commit both.${visible}`;
}

/** place_image: a candidate written into the repository at a path, with its credit (C5). */
export async function placeImageFor(
  projectId: string,
  input: { id?: unknown; path?: unknown },
): Promise<string> {
  const session = runningSession(projectId);
  if (!session?.deps.images || !session.work.externalId)
    return 'No work is running for this project.';
  const target = imagePath(String(input.path ?? ''));
  if (!target)
    return 'Give a path inside the repository ending in .jpg, .webp or .png, such as public/images/hero.jpg.';
  const scope = await imageScope(session);
  const taken = await takeImage(session.deps.images, scope, {
    id: String(input.id ?? ''),
    mime: target.mime,
  }).catch(() => ({ ok: false as const, text: 'The image could not be read; choose another.' }));
  return placeTaken(session, scope, target.path, taken);
}

/** generate_image: an image made from a description, written at a path, with its credit (C6). */
export async function generateImageFor(
  projectId: string,
  input: { prompt?: unknown; path?: unknown; shape?: unknown },
): Promise<string> {
  const session = runningSession(projectId);
  if (!session?.deps.images || !session.work.externalId)
    return 'No work is running for this project.';
  const target = imagePath(String(input.path ?? ''));
  if (!target)
    return 'Give a path inside the repository ending in .jpg, .webp or .png, such as public/images/hero.jpg.';
  const scope = await imageScope(session);
  const taken = await generateImage(session.deps.images, scope, {
    prompt: String(input.prompt ?? ''),
    shape: String(input.shape ?? 'landscape'),
    mime: target.mime,
  }).catch(() => ({
    ok: false as const,
    text: 'Generation failed this time; try another source.',
  }));
  return placeTaken(session, scope, target.path, taken);
}

/** request_secret (spec 021, C6): the agent asks the person for a secret the application needs. */
export async function requestSecretFor(
  projectId: string,
  input: { name?: unknown; reason?: unknown; service?: unknown },
): Promise<string> {
  const session = runningSession(projectId);
  if (!session?.deps.secrets) return 'No work is running for this project.';
  const asked = await requestSecret(
    session.deps.secrets,
    { accountId: session.work.accountId, projectId, slug: session.work.slug },
    { name: input.name, reason: input.reason, host: input.service, source: 'agent' },
  ).catch((error: unknown) => (error instanceof AppError ? error.code : 'refused'));
  if (asked === 'secret_name_invalid')
    return 'Give the name as an environment variable: upper-case letters, digits and _ (such as MAIL_API_KEY).';
  if (asked === 'secret_name_reserved')
    return 'This name belongs to the sandbox or to Pono; choose another one for the application.';
  if (asked === 'secret_host_invalid')
    return 'Give the service as a public host name, such as api.example.com, or leave it out.';
  if (typeof asked === 'string') return 'The request could not be recorded.';
  if (asked.state === 'given')
    return `${asked.name} is already given: it is in your environment and in ${APP_ENV_FILE}.`;
  return `Asked the person for ${asked.name}: they give it in Pono's console, never in a message. Go on without it (the application says clearly where it is missing). When it is given, it is added to ${APP_ENV_FILE}.`;
}

/**
 * Writes the application's secrets again in the running sandbox of a project, after the person gave,
 * replaced or removed one (spec 021): the file, and the services in the network list.
 */
export async function refreshAppSecrets(
  deps: WorkDeps,
  project: { accountId: string; projectId: string },
): Promise<void> {
  if (!deps.secrets) return;
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ external_id: string | null; state: string; network: string[] }>(
      'select external_id, state, network from sandboxes where project_id = $1',
      [project.projectId],
    );
    return found.rows[0];
  });
  if (!row?.external_id || row.state !== 'running') return;
  const app = await developmentSecrets(deps.secrets, project.accountId, project.projectId);
  const network = [...new Set([...row.network, ...app.hosts])];
  if (network.length !== row.network.length) {
    await deps.host.setNetwork(row.external_id, network);
    await withSystem(deps.db, (c) =>
      c.query('update sandboxes set network = $2, updated_at = now() where project_id = $1', [
        project.projectId,
        network,
      ]),
    );
  }
  const written = await writeEnvFile(deps.host, row.external_id, APP_ENV_FILE, app.variables);
  if (!written.ok)
    deps.onFailure?.('app_env_mismatch', new Error(`not whole: ${written.mismatches.join(', ')}`));
}

/** The agents that built something in a project, the last one first (spec 044). */
export async function projectAgents(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<{ agent: string; works: number; lastAt: Date }[]> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ agent: string; works: number; lastAt: Date }>(
      `select agent, count(*)::int as works, max(created_at) as "lastAt" from works
       where project_id = $1 and kind = 'build' and started_at is not null
       group by agent order by max(created_at) desc`,
      [projectId],
    );
    return found.rows;
  });
}
