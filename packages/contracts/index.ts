import { z } from 'zod';
import { CodingAgent, LinkedAgent } from './agents.ts';
import { ProjectObjective } from './objectives.ts';

export * from './agents.ts';
export * from './objectives.ts';
export * from './instructions.ts';

/** `GET /health`: the process is up. Never touches the database. */
export const HealthResponse = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponse>;

/** `GET /health/db`: the database answers, or is not configured, or is down. */
export const DatabaseHealthResponse = z.object({
  status: z.enum(['ok', 'unconfigured', 'down']),
});
export type DatabaseHealthResponse = z.infer<typeof DatabaseHealthResponse>;

/** Every error body: a code the interface translates, never a raw message. */
export const ErrorResponse = z.object({ error: z.object({ code: z.string() }) });
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/** `GET /v1/me`: the signed-in person, as the console and the chat see them. */
export const MeResponse = z.object({
  id: z.string(),
  login: z.string(),
  name: z.string().nullable(),
  role: z.enum(['member', 'admin']),
  /** False until the current terms are accepted: the console then shows the welcome screen. */
  termsAccepted: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;

/**
 * `GET /auth/providers`: where a person can sign in, and whether anyone may (`open`) or only the
 * accounts this server names.
 */
export const ProvidersResponse = z.object({ providers: z.array(z.string()), open: z.boolean() });
export type ProvidersResponse = z.infer<typeof ProvidersResponse>;

/** `GET /v1/admin/accounts`: every account, for administration. */
export const AdminAccountsResponse = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      login: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      role: z.enum(['member', 'admin']),
      createdAt: z.string(),
      termsAcceptedAt: z.string().nullable(),
    }),
  ),
});
export type AdminAccountsResponse = z.infer<typeof AdminAccountsResponse>;

/** `GET /v1/me/included`: what is left of the included agent's trial, in percent; never an amount. */
export const IncludedResponse = z.object({
  available: z.boolean(),
  leftPercent: z.number().int().min(0).max(100),
});
export type IncludedResponse = z.infer<typeof IncludedResponse>;

/** `GET /v1/agents`: each agent the person can connect, its state and last quotas; never a token. */
export const AgentsResponse = z.object({
  agents: z.array(
    z.object({
      agent: LinkedAgent,
      connectedAt: z.string().nullable(),
      /** When the sign-in itself says it ends; null when it does not say. */
      endsAt: z.string().nullable(),
      quotas: z.array(
        z.object({
          window: z.string(),
          usedPercent: z.number().nullable(),
          resetsAt: z.string().nullable(),
          observedAt: z.string(),
        }),
      ),
    }),
  ),
});
export type AgentsResponse = z.infer<typeof AgentsResponse>;

const ProjectState = z.enum(['creating', 'ready', 'failed']);
const ProjectStep = z.enum([
  'repository',
  'seed',
  'ci',
  'staging_branch',
  'protection',
  'database_production',
  'database_staging',
]);

export const ProjectSummary = z.object({
  slug: z.string(),
  name: z.string(),
  idea: z.string(),
  state: ProjectState,
  failedStep: ProjectStep.nullable(),
  failure: z.string().nullable(),
  /** `imported`: an existing repository brought into Pono (spec 022). */
  origin: z.enum(['created', 'imported']),
  createdAt: z.string(),
});
export type ProjectSummary = z.infer<typeof ProjectSummary>;

export const ProjectsResponse = z.object({ projects: z.array(ProjectSummary) });
export type ProjectsResponse = z.infer<typeof ProjectsResponse>;

/** The repositories the person administers and can bring into Pono (spec 022). */
export const ImportableResponse = z.object({
  repositories: z.array(
    z.object({
      fullName: z.string(),
      description: z.string(),
      private: z.boolean(),
      url: z.string(),
    }),
  ),
});
export type ImportableResponse = z.infer<typeof ImportableResponse>;

/** The project sheet: what the project owns. Database addresses are never part of it. */
export const ProjectSheetResponse = z.object({
  project: ProjectSummary,
  /** What the person agreed when they told the project (spec 072); null for one made otherwise. */
  objective: ProjectObjective.nullable().default(null),
  /** Its goal as the person reads it: the sheet's name for it, or their own words. */
  aim: z.object({ fr: z.string(), en: z.string() }).nullable().default(null),
  steps: z.array(
    z.object({
      step: ProjectStep,
      done: z.boolean(),
      externalId: z.string().nullable(),
      url: z.string().nullable(),
      detail: z.string().nullable(),
    }),
  ),
});
export type ProjectSheetResponse = z.infer<typeof ProjectSheetResponse>;

/** The project's sandbox, as the sheet shows it (spec 006). `none`: created at the first work. */
export const SandboxResponse = z.object({
  state: z.enum(['none', 'preparing', 'running', 'paused', 'stopped', 'failed']),
  failure: z.string().nullable(),
  /** Host names the agent can reach; everything else is blocked. */
  network: z.array(z.string()),
  /** What each host of the list is for (spec 009 fix): the relay, a package registry, a branch database. */
  roles: z.record(z.string(), z.enum(['relay', 'registry', 'database', 'agent', 'included'])),
  idleMinutes: z.number().int(),
});
export type SandboxResponse = z.infer<typeof SandboxResponse>;

/** The person's own sign-in to an agent, in this project's sandbox (spec 063); never a credential. */
export const SandboxAgent = z.object({
  agent: CodingAgent,
  signedInAt: z.string().nullable(),
  endsAt: z.string().nullable(),
});
export type SandboxAgent = z.infer<typeof SandboxAgent>;
export const SandboxAgentsResponse = z.object({ agents: z.array(SandboxAgent) });
export type SandboxAgentsResponse = z.infer<typeof SandboxAgentsResponse>;
/** The provider's page the person opens to sign in. */
export const SandboxSignInResponse = z.object({ url: z.string() });
export type SandboxSignInResponse = z.infer<typeof SandboxSignInResponse>;

/** A signed link to the application running in the sandbox. */
export const PreviewResponse = z.object({ url: z.string(), expiresAt: z.string() });
export type PreviewResponse = z.infer<typeof PreviewResponse>;

/** A work: one attempt of an agent on a request (spec 007). */
export const WorkResponse = z.object({
  id: z.string(),
  projectSlug: z.string(),
  agent: CodingAgent,
  request: z.string(),
  state: z.enum([
    'starting',
    'running',
    'done',
    'stopped',
    'interrupted',
    'waiting_quota',
    'failed',
  ]),
  failure: z.string().nullable(),
  stopReason: z.string().nullable(),
  summary: z.string().nullable(),
  resetsAt: z.string().nullable(),
  createdAt: z.string(),
  endedAt: z.string().nullable(),
  /** The git branch the work runs on (spec 008). */
  branch: z.string().nullable(),
  /** The spec this work builds (spec 009). */
  specId: z.string().nullable(),
  /** What became of the agent's commits. */
  delivery: z
    .discriminatedUnion('state', [
      z.object({ state: z.literal('delivering') }),
      z.object({ state: z.literal('nothing') }),
      z.object({ state: z.literal('failed'), reason: z.string() }),
      z.object({
        state: z.literal('refused'),
        refusals: z.array(
          z.union([
            z.object({ rule: z.literal('ci'), path: z.string() }),
            z.object({ rule: z.literal('secret'), path: z.string(), kind: z.string() }),
            z.object({ rule: z.literal('size'), bytes: z.number() }),
          ]),
        ),
      }),
      z.object({
        state: z.literal('pushed'),
        sha: z.string(),
        prNumber: z.number(),
        prUrl: z.string(),
        commits: z.number(),
        /** What Pono checked itself (spec 010). */
        facts: z
          .object({
            files: z.number(),
            insertions: z.number(),
            deletions: z.number(),
            preview: z.number().nullable(),
            /** The spec's tasks as the agent ticked them (spec 017). */
            tasks: z.object({ done: z.number(), total: z.number() }).optional(),
          })
          .optional(),
      }),
    ])
    .nullable(),
});
export type WorkResponse = z.infer<typeof WorkResponse>;

export const WorkListResponse = z.object({
  works: z.array(WorkResponse),
  /** Agents this person can launch: connected, and run by this server. */
  agents: z.array(CodingAgent),
});
export type WorkListResponse = z.infer<typeof WorkListResponse>;

/** One line of a work's feed. */
export const WorkItemResponse = z.object({
  seq: z.number().int(),
  at: z.string(),
  item: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('message'), text: z.string() }),
    z.object({ kind: z.literal('thought'), text: z.string() }),
    z.object({ kind: z.literal('tool'), id: z.string(), title: z.string(), status: z.string() }),
    z.object({
      kind: z.literal('plan'),
      entries: z.array(z.object({ content: z.string(), status: z.string() })),
    }),
    z.object({
      kind: z.literal('policy'),
      title: z.string(),
      decision: z.enum(['allowed', 'refused']),
      rule: z.string().nullable(),
    }),
    z.object({ kind: z.literal('link'), state: z.enum(['down', 'up']) }),
    z.object({ kind: z.literal('agent_exit'), code: z.number().nullable() }),
    z.object({ kind: z.literal('stderr'), text: z.string() }),
    z.object({
      kind: z.literal('step'),
      source: z.enum(['commit', 'agent']),
      key: z.string(),
      text: z.string(),
    }),
  ]),
});
export type WorkItemResponse = z.infer<typeof WorkItemResponse>;

export const WorkDetailResponse = z.object({
  work: WorkResponse,
  items: z.array(WorkItemResponse),
  /** Keys of the steps whose capture is ready (spec 010). */
  captures: z.array(z.string()),
});
export type WorkDetailResponse = z.infer<typeof WorkDetailResponse>;

/** The latest capture of each project, for its card (spec 038b); the image is the work's capture. */
export const ShotsResponse = z.object({
  shots: z.array(
    z.object({ slug: z.string(), workId: z.string(), key: z.string(), at: z.string() }),
  ),
});
export type ShotsResponse = z.infer<typeof ShotsResponse>;

/** A spec: one branch, one pull request, one path (spec 009). */
const SpecWorkResponse = z.object({
  /** Why it did not end well, in the words of `WORK_FAILURE`. */
  failure: z.string().nullable().default(null),
  id: z.string(),
  state: z.string(),
  /** When the agent's usage limit lifts, for a work stopped by it (spec 017). */
  resetsAt: z.string().nullable().default(null),
  summary: z.string().nullable(),
  delivery: WorkResponse.shape.delivery,
  createdAt: z.string(),
  endedAt: z.string().nullable(),
});

/** One criterion as the separate verifier judged it from the captures (spec 018). */
export const VERDICTS = ['pass', 'fail', 'unclear'] as const;
/** What a capture of the verifier shows (spec 038c): a page, or a step of a journey. */
export const CaptureSource = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('page'),
    path: z.string(),
    device: z.enum(['desktop', 'phone']),
    /** The page as it was on staging, before this spec. */
    before: z.boolean(),
  }),
  z.object({
    kind: z.literal('journey'),
    name: z.string(),
    step: z.number().int(),
    failed: z.boolean(),
  }),
]);
export type CaptureSource = z.infer<typeof CaptureSource>;
/** A capture a verdict rests on: its number in the verification, and what it shows. */
export const CriterionProof = z.object({ n: z.number().int().min(1), source: CaptureSource });
export type CriterionProof = z.infer<typeof CriterionProof>;
/** The proof to show first: the application as it is now, before the page as it was. */
export const mainProof = (proofs: readonly CriterionProof[]): CriterionProof | undefined =>
  proofs.find((p) => p.source.kind === 'journey' || !p.source.before) ?? proofs[0];
export const CriterionVerdict = z.object({
  criterion: z.number().int().min(1),
  verdict: z.enum(VERDICTS),
  reason: z.string().max(400),
  /** The captures it rests on (spec 038c); absent from a verdict given before. */
  proofs: z.array(CriterionProof).optional(),
});
export type CriterionVerdict = z.infer<typeof CriterionVerdict>;
/** The verifier's answer for a spec: running, done (one verdict per criterion), or unreadable. */
export const SpecVerdict = z.object({
  state: z.enum(['running', 'done', 'unreadable']),
  items: z.array(CriterionVerdict),
  /** The verification, whose captures are at `/v1/works/:id/proofs/:n` (spec 038c). */
  workId: z.string().nullable().default(null),
  at: z.string(),
});
export type SpecVerdict = z.infer<typeof SpecVerdict>;

export const SpecReview = z.object({
  state: z.enum(['running', 'done', 'unreadable']),
  summary: z.string().nullable(),
  lessons: z.array(z.string()),
  planChanges: z.array(z.string()),
  next: z.object({ id: z.string(), number: z.string(), title: z.string() }).nullable(),
  at: z.string(),
});
export type SpecReview = z.infer<typeof SpecReview>;

/** How far a check goes (spec 050): it does not run, it only tells, or a failure goes back to the agent. */
export const STEP_LEVELS = ['off', 'warn', 'block'] as const;
export type StepLevel = (typeof STEP_LEVELS)[number];
export const StepFinding = z.object({
  /** `high`: someone can use it now; `low`: worth knowing. */
  severity: z.enum(['high', 'low']),
  title: z.string(),
  file: z.string().nullable(),
  why: z.string(),
});
export type StepFinding = z.infer<typeof StepFinding>;
/** What a step of the checks found on the last delivery of a spec. `missed`: it could not run. */
export const SpecStep = z.object({
  id: z.string(),
  state: z.enum(['running', 'done', 'unreadable', 'missed']),
  findings: z.array(StepFinding),
  /** False when the package manager could not tell the known weaknesses. */
  audited: z.boolean(),
  at: z.string(),
});
export type SpecStep = z.infer<typeof SpecStep>;
const StepLevels = z.record(z.string(), z.enum(STEP_LEVELS));
/** `GET` and `PUT /v1/projects/:slug/steps` (spec 050). */
export const StepsResponse = z.object({
  steps: z.array(z.object({ id: z.string(), level: z.enum(STEP_LEVELS) })),
  /** Null once a step was changed by hand. */
  model: z.string().nullable(),
  models: z.array(z.object({ id: z.string(), levels: StepLevels })),
  /** An imported repository runs its own checks: Pono does not rewrite them. */
  ownChecks: z.boolean(),
});
export type StepsResponse = z.infer<typeof StepsResponse>;
export const StepsChange = z.union([
  z.strictObject({ model: z.string() }),
  z.strictObject({ levels: StepLevels.refine((l) => Object.keys(l).length > 0) }),
]);
export type StepsChange = z.infer<typeof StepsChange>;

/** The visitors at once a person may want held (spec 051). */
export const LOAD_VISITORS = [10, 25, 50, 100] as const;
export const LoadChange = z.strictObject({ visitors: z.literal(LOAD_VISITORS) });
/** What one number of visitors at once gave. */
export const LoadRung = z.object({
  visitors: z.number(),
  opened: z.number(),
  failed: z.number(),
  /** Among the failed, those the host refused by itself: its plan is the limit, not the code. */
  limited: z.number(),
  /** 95 pages in 100 came within this many milliseconds. */
  p95: z.number(),
  held: z.boolean(),
});
export type LoadRung = z.infer<typeof LoadRung>;
/** `GET`, `PUT` and `POST /v1/projects/:slug/load`; `?wait=1` answers at the end of a trial. */
export const LoadResponse = z.object({
  /** There is a test release to try. */
  ready: z.boolean(),
  visitors: z.number(),
  /** The newest first. */
  runs: z.array(
    z.object({
      id: z.string(),
      source: z.enum(['person', 'release']),
      state: z.enum(['running', 'done', 'failed']),
      failure: z.string().nullable(),
      wanted: z.number(),
      held: z.number().nullable(),
      pages: z.array(z.string()),
      rungs: z.array(LoadRung),
      /** The repair Pono proposed. */
      spec: z.string().nullable(),
      at: z.string(),
    }),
  ),
});
export type LoadResponse = z.infer<typeof LoadResponse>;

/** An autonomous work window (spec 035): days (1 Monday … 7 Sunday) and full hours, never named. */
export const AutonomyWindow = z.object({
  days: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  from: z.number().int().min(0).max(23),
  /** Before `from`: it ends the day after; equal: a whole day. */
  to: z.number().int().min(0).max(23),
});
export type AutonomyWindow = z.infer<typeof AutonomyWindow>;

const isTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** How far Pono goes without the person on a project (spec 035). */
export const AutonomySettings = z.object({
  /** `test`: built, then put in the test release without asking when every check is good (057). */
  level: z.enum(['signal', 'propose', 'build', 'test']),
  /** The first three levels for what breaks online (spec 028). */
  production: z.enum(['signal', 'propose', 'build']),
  windows: z.array(AutonomyWindow).max(10),
  timeZone: z.string().min(1).max(60).refine(isTimeZone),
  /** Over seven days; null: no budget. */
  weeklyMinutes: z.number().int().min(10).max(10080).nullable(),
  /** Whether the other connected agent may take over at a usage limit. */
  fallback: z.boolean(),
  /** What may start or propose work by itself (spec 056): the dates of the plan, a goal or a loop. */
  listens: z.object({ plan: z.boolean(), figure: z.boolean() }),
  /** The connected agent that starts; null: the first connected (056). */
  first: CodingAgent.nullable(),
});
export type AutonomySettings = z.infer<typeof AutonomySettings>;

/** `GET` and `PUT /v1/projects/:slug/autonomy`. */
export const AutonomyResponse = z.object({
  settings: AutonomySettings,
  minutesUsed: z.number(),
  /** The start of the window open now or of the next one. */
  nextStart: z.string().nullable(),
});
export type AutonomyResponse = z.infer<typeof AutonomyResponse>;

/** A proposed spec Pono will start by itself (`at`), or why it cannot (`held`) (spec 035). */
export const SpecAutostart = z.object({
  at: z.string().nullable(),
  held: z.enum(['no_window', 'budget']).nullable(),
});
export type SpecAutostart = z.infer<typeof SpecAutostart>;

/** The usage limit that stopped a spec's agent: when it lifts, and when Pono starts it again (037). */
export const SpecQuota = z.object({
  until: z.string().nullable(),
  /** Null: Pono cannot plan it, the person decides. */
  resumesAt: z.string().nullable().default(null),
});

/** What a pass of the quality loop left open (spec 070). */
export const PassPoint = z.object({
  kind: z.enum(['criterion', 'unclear', 'finding', 'tests']),
  text: z.string(),
  why: z.string(),
});
export type PassPoint = z.infer<typeof PassPoint>;
/**
 * `correct`: the agent went on by itself; `done`: nothing left; `stalled`: two passes in a row
 * brought nothing better; `limit`: as many corrections as the method allows.
 */
export const PassEnd = z.enum(['correct', 'done', 'stalled', 'limit']);
export type PassEnd = z.infer<typeof PassEnd>;
export const SpecPass = z.object({
  n: z.number().int(),
  points: z.array(PassPoint),
  ended: PassEnd,
  at: z.string(),
});
export type SpecPass = z.infer<typeof SpecPass>;

export const SpecResponse = z.object({
  id: z.string(),
  projectSlug: z.string(),
  number: z.string(),
  branch: z.string(),
  title: z.string(),
  request: z.string(),
  criteria: z.array(z.string()),
  /** The steps the spec is built in (spec 017). */
  tasks: z.array(z.string()).default([]),
  agent: CodingAgent,
  state: z.enum(['proposed', 'validated', 'in_progress', 'to_review', 'on_staging', 'abandoned']),
  /** Where the person's word is awaited. */
  gate: z.enum(['validate', 'review', 'stuck', 'queued']).nullable(),
  prNumber: z.number().nullable(),
  prUrl: z.string().nullable(),
  failure: z.string().nullable(),
  /** The agent's usage limit stopped the last work: when it lifts, if known (spec 017). */
  quota: SpecQuota.nullable().default(null),
  autostart: SpecAutostart.nullable().default(null),
  /** When the person chose to let it start (spec 053); null: in its turn. */
  notBefore: z.string().nullable().default(null),
  /** Its date starts nothing: the person cut « the plan » in the factory (spec 056). */
  dateOff: z.boolean().default(false),
  /** All good: Pono puts it in test itself once the code host's checks end (spec 057). */
  accepting: z.boolean().default(false),
  /** The separate verifier's last verdict (spec 018). */
  verdict: SpecVerdict.nullable().default(null),
  /** The other checks of the last delivery that ran in a session of their own (spec 050). */
  steps: z.array(SpecStep).default([]),
  /** The passes of the quality loop since the person's last word, oldest first (spec 070). */
  passes: z.array(SpecPass).default([]),
  /** The review once on staging (spec 019), and the next spec it proposed. */
  review: SpecReview.nullable().default(null),
  /** Who proposed the spec: the person (through the assistant or the console) or a review. */
  proposedBy: z
    .enum([
      'person',
      'review',
      'routine',
      'production',
      'member',
      'loop',
      'instruction',
      'goal',
      'issue',
      'bell',
      'check',
    ])
    .default('person'),
  /** The contributor who proposed it (spec 039); null once their account is gone. */
  proposer: z.string().nullable().default(null),
  /** Needs nothing from the specs still open: it does not wait for them (spec 038). */
  independent: z.boolean().default(false),
  /** Something was asked while the agent was busy: it goes as soon as the agent is free (038). */
  askWaiting: z.boolean().default(false),
  /** The agent brings what reached staging meanwhile into the branch (038). */
  catchingUp: z.boolean().default(false),
  lastWork: SpecWorkResponse.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SpecResponse = z.infer<typeof SpecResponse>;

export const SpecListResponse = z.object({
  specs: z.array(SpecResponse),
  agents: z.array(CodingAgent),
});
export type SpecListResponse = z.infer<typeof SpecListResponse>;

export const SpecDetailResponse = z.object({
  spec: SpecResponse,
  works: z.array(SpecWorkResponse),
  decisions: z.array(
    z.object({
      gate: z.enum(['validate', 'review', 'stuck', 'queued']),
      answer: z.enum(['yes', 'change', 'abandon']),
      comment: z.string().nullable(),
      actor: z.string(),
      /** `pono`: put in test without asking, as the person chose (spec 057). */
      source: z.enum(['console', 'assistant', 'pono']),
      at: z.string(),
    }),
  ),
  /** The pull request's checks at the code host (spec 010). */
  checks: z
    .object({
      /** `not_started`: the host refused to run them (its minutes, a payment). */
      state: z.enum(['none', 'pending', 'success', 'failure', 'not_started']),
      url: z.string().nullable(),
    })
    .nullable(),
});
export type SpecDetailResponse = z.infer<typeof SpecDetailResponse>;

/** `GET /v1/specs/:id/files`: what the pull request changes (spec 053). */
export const SpecFilesResponse = z.object({
  files: z.array(
    z.object({
      path: z.string(),
      state: z.enum(['added', 'changed', 'removed', 'renamed']),
      added: z.number(),
      removed: z.number(),
      patch: z.string().nullable(),
    }),
  ),
  more: z.boolean(),
});
export type SpecFilesResponse = z.infer<typeof SpecFilesResponse>;

/** The administrator's monitoring (spec 013). Amounts in micro-dollars. */
export const AdminMonitoringResponse = z.object({
  health: z.array(
    z.object({
      name: z.enum(['database', 'sandbox_host', 'code_host', 'database_host']),
      ok: z.boolean(),
      ms: z.number(),
      detail: z.string().nullable(),
    }),
  ),
  incidents: z.array(
    z.object({
      kind: z.string(),
      code: z.string(),
      sample: z.string(),
      count: z.number(),
      firstAt: z.string(),
      lastAt: z.string(),
    }),
  ),
  costs: z.object({
    available: z.boolean(),
    totalMicros: z.number(),
    capMicros: z.number(),
    byProject: z.array(
      z.object({ projectSlug: z.string(), login: z.string(), micros: z.number() }),
    ),
    unknownMicros: z.number(),
  }),
  databases: z.array(
    z.object({
      projectSlug: z.string(),
      step: z.string(),
      computeHours: z.number().nullable(),
      storageGb: z.number().nullable(),
    }),
  ),
  minutes: z.array(z.object({ login: z.string(), minutes: z.number(), works: z.number() })),
});
export type AdminMonitoringResponse = z.infer<typeof AdminMonitoringResponse>;

const BenchScores = z.object({
  design: z.number(),
  clarity: z.number(),
  fidelity: z.number(),
  phone: z.number(),
  total: z.number(),
  why: z.string(),
});

/** The quality bench (spec 024): the references and the last passes, administrator only. */
export const AdminBenchResponse = z.object({
  /** The skills' fingerprint now; a pass made on another one was made on other skills. */
  fingerprint: z.string(),
  auto: z.boolean(),
  references: z.array(z.object({ id: z.string(), name: z.string(), criteria: z.number() })),
  runs: z.array(
    z.object({
      id: z.string(),
      fingerprint: z.string(),
      state: z.enum(['running', 'done']),
      createdAt: z.string(),
      endedAt: z.string().nullable(),
      entries: z.array(
        z.object({
          id: z.string(),
          reference: z.string(),
          name: z.string(),
          project: z.string(),
          state: z.enum(['building', 'judging', 'judged', 'unreadable', 'failed']),
          failure: z.string().nullable(),
          scores: BenchScores.nullable(),
          previous: BenchScores.nullable(),
          better: z.enum(['new', 'previous', 'same']).nullable(),
          goingDown: z.boolean().nullable(),
          captures: z.array(z.object({ position: z.number(), label: z.string() })),
        }),
      ),
    }),
  ),
});
export type AdminBenchResponse = z.infer<typeof AdminBenchResponse>;

/** A person's own minutes this month: never an amount (spec 013). */
export const MinutesResponse = z.object({ minutes: z.number(), works: z.number() });
export type MinutesResponse = z.infer<typeof MinutesResponse>;

/** The moment the person chose for her summary (spec 036): days (1 Monday), a full hour. */
export const SummarySettings = z.object({
  days: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  hour: z.number().int().min(0).max(23),
  timeZone: z.string().min(1).max(60).refine(isTimeZone),
});
export type SummarySettings = z.infer<typeof SummarySettings>;
export const SummaryResponse = z.object({
  settings: SummarySettings.nullable(),
  nextAt: z.string().nullable(),
});
export type SummaryResponse = z.infer<typeof SummaryResponse>;

/** « À décider » (spec 027): what waits for the person's word, and her e-mail choice. */
export const WaitingResponse = z.object({
  items: z.array(
    z.object({
      kind: z.enum([
        'validate',
        'review',
        'stuck',
        'limit',
        'secret',
        'release',
        'signal',
        'loop',
        'instruction',
        'goal',
        'ask',
        'ring',
      ]),
      project: z.object({ slug: z.string(), name: z.string() }),
      subject: z.string(),
      verdict: z
        .object({ pass: z.number(), fail: z.number().default(0), total: z.number() })
        .nullable(),
      since: z.string(),
      /** An agent at its usage limit: when it can be started again, if known (spec 027b). */
      resumesAt: z.string().nullable(),
      /** A proposal Pono could not start by itself (spec 035). */
      held: z.enum(['no_window', 'budget']).nullable().default(null),
      /** The spec repairs what is broken online (spec 028): it comes first. */
      repairs: z.boolean().optional(),
      /** The contributor who proposed the spec (spec 039). */
      from: z.string().nullable().optional(),
      path: z.string(),
    }),
  ),
  mail: z.object({ enabled: z.boolean(), available: z.boolean() }),
  summary: SummaryResponse.default({ settings: null, nextAt: null }),
});
export type WaitingResponse = z.infer<typeof WaitingResponse>;

/**
 * `.pono/plan.yaml`, version 1 (spec 014, D-026): the project's roadmap in its repository. Phases in
 * order, each with its specs; changed only by pull request. Unknown fields are kept and ignored.
 */
export const PLAN_STATES = ['todo', 'in_progress', 'waiting', 'done', 'abandoned'] as const;
/**
 * A date of the plan (spec 016): written `YYYY-MM-DD`. Kept as written here; whether it is a real day
 * is checked with the plan's other problems, so one wrong date never hides the whole plan.
 */
const PlanDate = z.preprocess(
  (value) =>
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : value == null
        ? undefined
        : String(value),
  z.string().optional(),
);
export const PlanSpec = z.looseObject({
  id: z.union([z.string().min(1), z.number()]).transform(String),
  name: z.string().min(1),
  state: z.enum(PLAN_STATES),
  /** Not to start before this day. */
  not_before: PlanDate,
  /** To finish by this day. */
  due: PlanDate,
  /** The ids of the specs to finish before this one (spec 075). */
  after: z
    .array(z.union([z.string().min(1), z.number()]).transform(String))
    .nullish()
    .transform((ids) => ids ?? []),
  /** The tool the person has to connect for it. */
  tool: z.string().trim().max(80).nullish(),
});
export const PlanPhase = z.looseObject({
  id: z.union([z.string().min(1), z.number()]).transform(String),
  title: z.string().min(1),
  exit: z.string().optional(),
  /** The day the phase should be finished. */
  milestone: PlanDate,
  specs: z
    .array(PlanSpec)
    .nullish()
    .transform((specs) => specs ?? []),
});
export const PlanFile = z.looseObject({
  version: z.literal(1),
  project: z.string().min(1),
  phases: z
    .array(PlanPhase)
    .nullish()
    .transform((phases) => phases ?? []),
});
export type PlanFile = z.infer<typeof PlanFile>;

/** What reading a YAML file gave: a value, or where it broke (specs 014, 015). */
export type ParsedYaml =
  { ok: true; value: unknown } | { ok: false; line: number | null; message: string };

/**
 * A method, version 1 (spec 015, D-027): how a kind of project is framed and built, as data. Pono
 * ships base methods; a person writes their own. A method only adds: it holds none of Pono's guards.
 * Unknown fields are kept, for the sections later specs add (spec, quality, review).
 */
export const MethodPhase = z.looseObject({
  title: z.string().trim().min(1).max(100),
  exit: z.string().trim().max(300).optional(),
  specs: z
    .array(z.string().trim().min(1).max(150))
    .max(15)
    .nullish()
    .transform((specs) => specs ?? []),
});
/** A count kept between two bounds: at least `min`, at most `max`. */
const Bounds = z
  .object({
    min: z.number().int().min(0).max(20).optional(),
    max: z.number().int().min(1).max(20).optional(),
  })
  .refine((b) => b.min === undefined || b.max === undefined || b.min <= b.max, {
    message: 'min is above max',
  });
/**
 * What a good spec holds for this kind of project (spec 017): how many acceptance criteria and
 * tasks, and the writing rules the assistant follows. Pono says the gaps; it never refuses a spec.
 */
export const MethodSpec = z.looseObject({
  criteria: Bounds.optional(),
  tasks: Bounds.optional(),
  rules: z
    .array(z.string().trim().min(1).max(300))
    .max(12)
    .nullish()
    .transform((r) => r ?? []),
});
export type MethodSpec = z.infer<typeof MethodSpec>;
/** A skill Pono installs in the sandbox (spec 018): lowercase letters, digits and dashes. */
export const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** How the work of a project is checked (spec 018): skills, pages looked at, verifier, CI. */
export const IMAGE_SOURCES = ['photos', 'library', 'generate'] as const;
export type ImageSource = (typeof IMAGE_SOURCES)[number];
export const MethodQuality = z.looseObject({
  skills: z
    .array(z.string().regex(SKILL_NAME, 'a skill name: lowercase letters, digits and dashes'))
    .max(6)
    .nullish()
    .transform((s) => s ?? []),
  pages: z
    .array(
      z
        .string()
        .regex(/^\/[^\s]*$/, 'a path of the application, starting with /')
        .max(200),
    )
    .max(6, 'six pages at most')
    .nullish()
    .transform((p) => (p?.length ? p : ['/'])),
  verify: z.boolean().default(true),
  /** How many times what the checks found goes back to the agent by itself (spec 070). */
  passes: z.number().int().min(0).max(8).optional(),
  /** Before spec 070; only its zero still counts: nothing goes back. */
  ci_retries: z.number().int().min(0).max(3).optional(),
  /** Where the agent's images come from, in order (spec 018b): the person's photos, a free library, generation. */
  images: z
    .array(z.enum(IMAGE_SOURCES, { error: 'photos, library or generate' }))
    .max(3)
    .nullish()
    .transform((s) => (s ? [...new Set(s)] : [...IMAGE_SOURCES])),
});
export type MethodQuality = z.infer<typeof MethodQuality>;
/** Without a word of the method: five corrections, the loop stops earlier when it brings nothing. */
export const correctionsOf = (quality: MethodQuality): number =>
  quality.passes ?? (quality.ci_retries === 0 ? 0 : 5);
/** The review of each spec once on staging (spec 019): what it covers, and what it proposes. */
/** The review's points when a method writes only `next` (spec 019). */
export const REVIEW_POINTS = [
  'Which criteria hold, and what the verifier said.',
  'What the plan should change (phases, order, days).',
  'The lesson worth keeping for the next specs.',
  'The next spec of the plan, small enough for one pull request.',
];
export const MethodReview = z.looseObject({
  points: z
    .array(z.string().trim().min(1).max(200))
    .min(1, 'one point at least')
    .max(6, 'six points at most')
    .default(REVIEW_POINTS),
  /** propose: the next spec is proposed and waits for « yes »; signal: the review only. */
  next: z.enum(['propose', 'signal'], { error: 'propose or signal' }).default('propose'),
});
export type MethodReview = z.infer<typeof MethodReview>;
/** What version 1 is for (spec 061): the level changes how far the plan goes, never the care. */
export const PROJECT_LEVELS = ['trial', 'launch', 'full'] as const;
export type ProjectLevel = (typeof PROJECT_LEVELS)[number];
const levelPhases = z.array(MethodPhase).min(1).max(12).optional();
export const MethodLevel = z.looseObject({
  /** What the person gets, in one sentence. */
  for: z.string().trim().min(1).max(200),
  /** What this level does not do yet, said before the person chooses. */
  leaves_out: z.string().trim().min(1).max(200),
  /** The phases of this level, instead of the method's. */
  phases: levelPhases,
  /** The phases that come after them. */
  adds: levelPhases,
});
export type MethodLevel = z.infer<typeof MethodLevel>;
export const METHOD_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MethodFile = z.looseObject({
  version: z.literal(1),
  id: z.string().max(40).regex(METHOD_ID, 'lowercase letters, digits and single dashes'),
  label: z.string().trim().min(1).max(60),
  when: z.string().trim().max(300).default(''),
  questions: z
    .array(z.string().trim().min(1).max(200))
    .max(5, 'five questions at most')
    .nullish()
    .transform((q) => q ?? []),
  phases: z
    .array(MethodPhase)
    .max(12)
    .nullish()
    .transform((p) => p ?? []),
  /** How far version 1 goes (spec 061); a level left out is read from the phases. */
  levels: z
    .strictObject(
      {
        trial: MethodLevel.optional(),
        launch: MethodLevel.optional(),
        full: MethodLevel.optional(),
      },
      {
        error: (issue) =>
          issue.code === 'unrecognized_keys' ? 'trial, launch or full' : undefined,
      },
    )
    .optional(),
  requirements: z
    .array(z.string().trim().min(1).max(300))
    .max(20)
    .nullish()
    .transform((r) => r ?? []),
  /** What a good spec holds (spec 017). */
  spec: MethodSpec.optional(),
  quality: MethodQuality.optional(),
  review: MethodReview.optional(),
});
export type MethodFile = z.infer<typeof MethodFile>;

/** A spec of the roadmap: the plan's entry, joined to Pono's spec of the same number (spec 016). */
export const ROADMAP_COLUMNS = ['todo', 'doing', 'decide', 'done', 'abandoned'] as const;
export const RoadmapSpec = z.object({
  id: z.string(),
  name: z.string(),
  column: z.enum(ROADMAP_COLUMNS),
  notBefore: z.string().nullable(),
  due: z.string().nullable(),
  /** What it still waits for, by name, and the tool to connect (spec 075). */
  after: z.array(z.string()).default([]),
  tool: z.string().nullable().default(null),
  /** The phase's number, 1-based; null for a spec of Pono the plan does not list. */
  phase: z.number().nullable(),
  pono: z
    .object({
      id: z.string(),
      number: z.string(),
      title: z.string(),
      state: SpecResponse.shape.state,
      gate: SpecResponse.shape.gate,
      prNumber: z.number().nullable(),
      prUrl: z.string().nullable(),
      quota: SpecQuota.nullable().default(null),
      autostart: SpecAutostart.nullable().default(null),
    })
    .nullable(),
});
export type RoadmapSpec = z.infer<typeof RoadmapSpec>;

export const RoadmapPhase = z.object({
  number: z.number(),
  id: z.string(),
  title: z.string(),
  exit: z.string().nullable(),
  milestone: z.string().nullable(),
  status: z.enum(['done', 'current', 'planned']),
  specs: z.array(RoadmapSpec),
  done: z.number(),
});
export type RoadmapPhase = z.infer<typeof RoadmapPhase>;

export const RoadmapEvent = z.object({
  date: z.string(),
  kind: z.enum(['milestone', 'due', 'not_before', 'staging']),
  title: z.string(),
  phase: z.number().nullable(),
  spec: z.string().nullable(),
});
export type RoadmapEvent = z.infer<typeof RoadmapEvent>;

/** The project's roadmap, read in `.pono/plan.yaml` (spec 016). */
export const Roadmap = z.object({
  phases: z.array(RoadmapPhase),
  /** The current phase's number; null when every phase is finished or none exists. */
  current: z.number().nullable(),
  specs: z.object({ done: z.number(), total: z.number() }),
  /** Pono's specs the plan does not list. */
  outside: z.array(RoadmapSpec),
  /** The spec waiting for the person's word, the first of them. */
  decision: RoadmapSpec.nullable(),
  /** The next milestone not passed: the current phase's, else the next one written. */
  milestone: z.object({ date: z.string(), phase: z.number() }).nullable(),
  events: z.array(RoadmapEvent),
});
export type Roadmap = z.infer<typeof Roadmap>;

export const RoadmapResponse = z.object({
  project: z.object({ slug: z.string(), name: z.string() }),
  /** False when the repository cannot be read now. */
  readable: z.boolean(),
  /** The branch read: `staging`, else `main`. */
  ref: z.string().nullable(),
  /** `.pono/plan.yaml` as it is in the repository; null when missing. */
  text: z.string().nullable(),
  problems: z.array(z.string()),
  roadmap: Roadmap.nullable(),
  /** The calendar address: only when it was made; the address itself is shown once. */
  calendar: z.object({ createdAt: z.string() }).nullable(),
});
export type RoadmapResponse = z.infer<typeof RoadmapResponse>;

export const CalendarResponse = z.object({ url: z.string(), createdAt: z.string() });
export type CalendarResponse = z.infer<typeof CalendarResponse>;

/** One photo the person gave to a project (spec 018b): the agent can put it in the site. */
export const ProjectPhoto = z.object({
  id: z.string(),
  description: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  createdAt: z.string(),
});
export type ProjectPhoto = z.infer<typeof ProjectPhoto>;
export const PhotosResponse = z.object({
  photos: z.array(ProjectPhoto),
  limit: z.number().int(),
});
export type PhotosResponse = z.infer<typeof PhotosResponse>;

// Spec 021: the secrets of a project's application. Names, scopes and dates only, never a value.
export const AppSecret = z.object({
  name: z.string(),
  scope: z.enum(['development', 'production']),
  host: z.string().nullable(),
  updatedAt: z.string(),
});
export type AppSecret = z.infer<typeof AppSecret>;
export const SecretRequest = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(['development', 'production']),
  reason: z.string(),
  host: z.string().nullable(),
  source: z.enum(['agent', 'assistant']),
  createdAt: z.string(),
});
export type SecretRequest = z.infer<typeof SecretRequest>;
export const SecretsResponse = z.object({
  secrets: z.array(AppSecret),
  requests: z.array(SecretRequest),
  limit: z.number().int(),
});
export type SecretsResponse = z.infer<typeof SecretsResponse>;

/** The categories of outside tools a project can use (spec 038d). */
export const TOOL_CATEGORIES = [
  'hosting',
  'database',
  'email',
  'payment',
  'errors',
  'audience',
] as const;
const ToolCategory = z.enum(TOOL_CATEGORIES);
export type ToolCategory = z.infer<typeof ToolCategory>;

/** What a gesture at a linked server does, the least strict first (spec 048). */
export const GESTURE_KINDS = ['read', 'write', 'delete'] as const;
/** What the person allows: at once, after their « yes », never. */
export const GESTURE_LEVELS = ['open', 'ask', 'closed'] as const;

/** One of the person's own accounts at a tool: never its key. */
export const ToolAccount = z.object({
  id: z.string(),
  kind: z.string(),
  /** What it can do for a project: one key may serve several (spec 045). */
  categories: z.array(ToolCategory),
  label: z.string(),
  /** A self-hosted tool's address. */
  address: z.string().nullable(),
  /** Whose account the tool says it is. */
  identity: z.string(),
  /** Where it can put things: teams, servers, organisations, verified domains, sites. */
  places: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      /** Something new is made there. */
      fresh: z.boolean().optional(),
    }),
  ),
  /** For a kind with two keys: those it holds. */
  modes: z.array(z.enum(['test', 'live'])),
  /** For a linked server: how many gestures of each kind it has (spec 048). */
  gestures: z.object({ read: z.number(), write: z.number(), delete: z.number() }).nullable(),
  /** The site where the person signed in, when they gave no key (spec 048b). */
  signedIn: z.string().nullable().default(null),
  /** What went wrong at the last check, as a code. */
  problem: z.string().nullable(),
  checkedAt: z.string(),
  projects: z.array(z.object({ slug: z.string(), name: z.string() })),
});
export type ToolAccount = z.infer<typeof ToolAccount>;

/** `GET /v1/tools`: what can be connected, and what is. */
export const ToolsResponse = z.object({
  kinds: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      categories: z.array(ToolCategory),
      selfHosted: z.boolean(),
      /** It also takes a name and a password. */
      signIn: z.boolean(),
      /** It may ask no key at all; one with no category is a server, opened project by project (048). */
      keyless: z.boolean(),
      /** It has a key for tests and a real one (spec 047). */
      testKey: z.boolean(),
      /** Where the key is made: an address, or a path on the person's own server. */
      keyPage: z.string(),
      /** What a project's agent can read there, through Pono (spec 038f); empty when nothing. */
      reads: z.array(z.string()),
    }),
  ),
  accounts: z.array(ToolAccount),
});
export type ToolsResponse = z.infer<typeof ToolsResponse>;

/** `GET /v1/stack`: the person's default tool for each need, taken by every project they create (046). */
export const StackResponse = z.object({
  stack: z.array(
    z.object({
      category: ToolCategory,
      kind: z.string(),
      /** What a new project would use today; null when something is missing. */
      tool: z.string().nullable(),
      place: z.string().nullable(),
      sender: z.string().nullable(),
      /** What the person still has to do: link an account, or say which one, where, or from whom. */
      needs: z.enum(['link', 'account', 'place', 'sender']).nullable(),
    }),
  ),
});
export type StackResponse = z.infer<typeof StackResponse>;

/** `GET /v1/projects/:slug/tools`: the account used in each category that has one. */
export const ProjectToolsResponse = z.object({
  choices: z.array(
    z.object({
      category: ToolCategory,
      tool: z.string(),
      place: z.string().nullable(),
      sender: z.string().nullable(),
      /** Where the person sees this project at the tool. */
      page: z.string().nullable(),
      /**
       * The addresses the tool must call on the application (spec 047); `set`: Pono did it, else the
       * person adds it at the tool.
       */
      bells: z.array(
        z.object({
          scope: z.enum(['development', 'production']),
          url: z.string(),
          set: z.boolean(),
        }),
      ),
      /** The project's agent may read it, through Pono. */
      agentReads: z.boolean(),
    }),
  ),
  /** What the person's stack proposed at the creation and could not give, with the reason (046). */
  missed: z.array(z.object({ category: ToolCategory, kind: z.string(), problem: z.string() })),
});
export type ProjectToolsResponse = z.infer<typeof ProjectToolsResponse>;

/** `GET /v1/projects/:slug/servers`: the MCP servers its agent may use, and what it asked (048). */
const GestureLevel = z.enum(GESTURE_LEVELS);
const GestureKind = z.enum(GESTURE_KINDS);
export const ProjectServersResponse = z.object({
  servers: z.array(
    z.object({
      tool: z.string(),
      rules: z.object({ read: GestureLevel, write: GestureLevel, delete: GestureLevel }),
      gestures: z.array(
        z.object({
          name: z.string(),
          title: z.string(),
          description: z.string(),
          kind: GestureKind,
          level: GestureLevel,
          /** The person set it apart from its kind. */
          apart: z.boolean(),
        }),
      ),
    }),
  ),
  /** Those that wait first, then the last ones decided. */
  asks: z.array(
    z.object({
      id: z.string(),
      server: z.string(),
      gesture: z.string(),
      kind: GestureKind,
      /** The exact values that would be sent. */
      arguments: z.record(z.string(), z.unknown()),
      reason: z.string(),
      state: z.enum(['waiting', 'running', 'done', 'failed', 'unknown', 'refused']),
      /** What the server answered. */
      answer: z.string().nullable(),
      askedAt: z.string(),
      decidedAt: z.string().nullable(),
    }),
  ),
});
export type ProjectServersResponse = z.infer<typeof ProjectServersResponse>;

/** The test release of a project (spec 025): where it is, what it holds, how it went. */
export const RELEASE_STATES = [
  'starting',
  'building',
  'checking',
  'live',
  'failed',
  'replaced',
] as const;
const ReleasedSpec = z.object({ id: z.string(), number: z.string(), title: z.string() });
export const ProjectReleasesResponse = z.object({
  /** The hosting account the project chose; null when none. */
  hosting: z
    .object({ kind: z.string(), name: z.string(), label: z.string(), place: z.string() })
    .nullable(),
  /** The files the host needs and the project lacks, read before the first release. */
  missing: z.array(z.string()),
  /** The spec adding them, still open. */
  prepareSpec: z.string().nullable(),
  /** Where the live release answers. */
  address: z.string().nullable(),
  /** Something of this project lives at the host. */
  exists: z.boolean(),
  /** Accepted since the live release. */
  pending: z.array(ReleasedSpec),
  /** How many specs were accepted in all. */
  accepted: z.number(),
  releases: z.array(
    z.object({
      id: z.string(),
      state: z.enum(RELEASE_STATES),
      commit: z.string().nullable(),
      failure: z.string().nullable(),
      detail: z.string().nullable(),
      fixSpec: z.string().nullable(),
      /** An earlier version served again (spec 026). */
      back: z.boolean(),
      /** Only the address changed: this one (spec 029). */
      domain: z.string().nullable(),
      image: z.boolean(),
      /** What it brought. */
      specs: z.array(ReleasedSpec),
      at: z.string(),
      endedAt: z.string().nullable(),
    }),
  ),
});
export type ProjectReleasesResponse = z.infer<typeof ProjectReleasesResponse>;

/** `GET …/releases/live` (spec 026): what everyone sees, and how to come back. */
export const LiveReleasesResponse = ProjectReleasesResponse.extend({
  /** The version served before this one, when the person can go back to it. */
  previous: z
    .object({
      id: z.string(),
      at: z.string(),
      /** It cannot live with the database as the version online left it. */
      needsDatabase: z.boolean(),
    })
    .nullable(),
  /** After going back: the copy of the database from before the release that was undone. */
  database: z.object({ at: z.string(), needed: z.boolean() }).nullable(),
  /** When the database was put back too. */
  restoredAt: z.string().nullable(),
  /** Whether the person's own domain can be put on it (spec 029). */
  domains: z.boolean(),
  domain: z
    .object({
      name: z.string(),
      /** Waiting for its records, being secured, or in service. */
      state: z.enum(['waiting', 'securing', 'set']),
      problem: z.string().nullable(),
      /** Who answers for the domain: where the records are written. */
      managedBy: z.string().nullable(),
      records: z.array(
        z.object({
          type: z.enum(['A', 'CNAME']),
          name: z.string(),
          /** What to type in the « name » field: `@`, `www`… */
          label: z.string(),
          value: z.string(),
          state: z.enum(['ok', 'missing', 'wrong', 'extra']),
          seen: z.array(z.string()),
        }),
      ),
      checkedAt: z.string().nullable(),
      /** Pono still looks by itself, at the hour. */
      watched: z.boolean(),
    })
    .nullable(),
});
export type LiveReleasesResponse = z.infer<typeof LiveReleasesResponse>;

/** `GET …/releases/live/checks`: the same for every project; a warning can be accepted, never a block. */
export const LIVE_CHECKS = ['test', 'ci', 'keys', 'migrations', 'load'] as const;
export const LiveChecksResponse = z.object({
  /** The exact commit these checks are about; what goes live is that one. */
  commit: z.string(),
  /** The commits people do not see yet, those made outside a spec included. */
  changes: z.number(),
  /** The production keys given, changed or removed since the version people see. */
  keys: z.array(z.string()),
  checks: z.array(
    z.object({
      id: z.enum(LIVE_CHECKS),
      state: z.enum(['ok', 'warns', 'blocks']),
      /** Why, as a code. */
      reason: z.string().nullable(),
      /** The names concerned: checks, keys or files. */
      items: z.array(z.string()),
    }),
  ),
});
export type LiveChecksResponse = z.infer<typeof LiveChecksResponse>;

/** `GET /v1/projects/:slug/signals` (spec 028): what broke since the application is online. */
export const SignalsResponse = z.object({
  /** A release is online: Pono opens it every hour. */
  live: z.boolean(),
  lookedAt: z.string().nullable(),
  /** The last reading of its packages (spec 075); null before the first one. */
  packages: z
    .object({
      /** False without a list of packages Pono can read. */
      followed: z.boolean(),
      total: z.number(),
      flaws: z.number(),
      lookedAt: z.string(),
    })
    .nullable()
    .default(null),
  /** The application tells its errors; false for one made before it could. */
  reports: z.boolean(),
  /** The person's own error tracker (spec 028b); `ready` when the application can speak to it. */
  tracker: z.object({ name: z.string(), page: z.string(), ready: z.boolean() }).nullable(),
  /** The spec under way that teaches it. */
  setupSpec: z.string().nullable(),
  signals: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['error', 'down', 'checks', 'package', 'old']),
      message: z.string(),
      path: z.string().nullable(),
      count: z.number(),
      state: z.enum(['open', 'fixing', 'fixed', 'ignored']),
      /** It came back after its repair was online. */
      returned: z.boolean(),
      spec: z
        .object({
          id: z.string(),
          number: z.string(),
          title: z.string(),
          accepted: z.boolean(),
          online: z.boolean(),
        })
        .nullable(),
      firstAt: z.string(),
      lastAt: z.string(),
    }),
  ),
});
export type SignalsResponse = z.infer<typeof SignalsResponse>;

const InBoth = z.object({ fr: z.string(), en: z.string() });
/** One figure somebody gives, as data (spec 041): nothing that shows it knows it by name. */
export const Measure = z.object({
  key: z.string(),
  name: InBoth,
  unit: z.enum(['count', 'share', 'seconds', 'money']),
  /** With `money`: XOF, EUR… */
  currency: z.string().optional(),
  /** Which way is good news. */
  better: z.enum(['up', 'down']),
});
export type Measure = z.infer<typeof Measure>;
export const MEASURE_PERIODS = [7, 30] as const;

/** `GET /v1/projects/:slug/measures?days=7` (spec 041): figures of a period and of the one before. */
export const MeasuresResponse = z.object({
  days: z.number(),
  /** The site everyone sees exists. */
  live: z.boolean(),
  /** The audience tool chosen, and where the person sees the project there. */
  tool: z.object({ name: z.string(), page: z.string().nullable() }).nullable(),
  /** The application knows how to tell its visits; false for one made before it could. */
  ready: z.boolean(),
  /** The spec under way that teaches it. */
  setupSpec: z.string().nullable(),
  /** The live site was released since the tool was chosen: it tells its visits. */
  sending: z.boolean(),
  /** Each says its own name: what shows them knows none. `now` null means no figure. */
  measures: z.array(
    Measure.extend({
      source: z.enum(['audience', 'app', 'pono']),
      now: z.number().nullable(),
      before: z.number().nullable(),
    }),
  ),
  tops: z.array(
    z.object({
      key: z.string(),
      name: InBoth,
      rows: z.array(z.object({ name: z.string(), value: z.number() })),
    }),
  ),
  /** Since when each source counts: before, a low figure only says that it is new (042). */
  since: z.object({ audience: z.string().nullable(), app: z.string().nullable() }),
  /** The application's own figures (041b): whether it can tell them, the spec under way, the last reading. */
  app: z.object({
    ready: z.boolean(),
    setupSpec: z.string().nullable(),
    readAt: z.string().nullable(),
    problem: z.string().nullable(),
    empty: z.boolean(),
  }),
  /** When the tool was last read, and why the last reading failed, as a tool's code. */
  readAt: z.string().nullable(),
  problem: z.string().nullable(),
  /** The tool answered and had received nothing yet: it can be read again at once. */
  empty: z.boolean(),
});
export type MeasuresResponse = z.infer<typeof MeasuresResponse>;

/** `below` and `above` compare with a value; `falls` and `rises` with the period before, in percent. */
export const LOOP_TESTS = ['below', 'above', 'falls', 'rises'] as const;
export const LOOP_LEVELS = ['signal', 'propose', 'build'] as const;
export const MAX_LOOP_ASK = 500;

/** When a figure moves, what Pono does (spec 042). A share is written in percent. */
export const NewLoop = z.object({
  /** « source:key » of a measure of the project. */
  measure: z.string().min(3).max(80),
  test: z.enum(LOOP_TESTS),
  value: z.number().min(0).max(1e12),
  days: z.literal(MEASURE_PERIODS),
  ask: z.string().trim().max(MAX_LOOP_ASK).default(''),
  level: z.enum(LOOP_LEVELS).default('propose'),
  locale: z.enum(['fr', 'en']).default('fr'),
});
export type NewLoop = z.infer<typeof NewLoop>;

const LoopMeasure = Measure.extend({ id: z.string() });
export const LoopSentence = NewLoop.omit({ locale: true });
export type LoopSentence = z.infer<typeof LoopSentence>;
export {
  amountOf,
  compares,
  conditionOf,
  phraseOf,
  readingOf,
  valueFits,
  type LoopNamed,
} from './loops.ts';

export { clean, langOf } from './outside.ts';
/** What comes from outside and may wake Pono (spec 049). */
export const BELL_LEVELS = ['note', 'signal', 'propose', 'build'] as const;
export const ARRIVAL_OUTCOMES = ['noted', 'told', 'card', 'agent', 'waiting'] as const;
export type ArrivalOutcome = (typeof ARRIVAL_OUTCOMES)[number];
/** Why: `work` and `chosen` are the ordinary ways; the others say what stopped it. */
export const ARRIVAL_REASONS = [
  'work',
  'chosen',
  'stranger',
  'full',
  'over',
  'level',
  'no_agent',
] as const;
export type ArrivalReason = (typeof ARRIVAL_REASONS)[number];

export const WakeSources = z.object({ issues: z.boolean(), remarks: z.boolean() });
export type WakeSources = z.infer<typeof WakeSources>;
export const NewBell = z
  .object({
    name: z.string().trim().min(1).max(60),
    /** What the person wants done when it rings, in their words. */
    ask: z.string().trim().max(MAX_LOOP_ASK).default(''),
    level: z.enum(BELL_LEVELS).default('propose'),
    paused: z.boolean().default(false),
  })
  // A card needs to say what is to be done.
  .refine((b) => b.level === 'note' || b.level === 'signal' || b.ask.length >= 3);
export type NewBell = z.infer<typeof NewBell>;

/** `GET /v1/projects/:slug/wake-ups` (spec 049). */
export const WakeUpsResponse = z.object({
  /** Null while Pono hears nothing from the code host. */
  sources: WakeSources.nullable(),
  bells: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      ask: z.string(),
      level: z.enum(BELL_LEVELS),
      paused: z.boolean(),
      /** Whoever knows it can ring. */
      address: z.string(),
      rangAt: z.string().nullable(),
    }),
  ),
  arrivals: z.array(
    z.object({
      id: z.string(),
      source: z.enum(['issue', 'remark', 'bell']),
      /** The name of its bell; null once it is removed, and for the others. */
      bell: z.string().nullable(),
      title: z.string(),
      detail: z.string().nullable(),
      url: z.string().nullable(),
      author: z.string().nullable(),
      count: z.number(),
      outcome: z.enum(ARRIVAL_OUTCOMES),
      reason: z.enum(ARRIVAL_REASONS),
      /** « Tell me »: it waits to be seen. */
      waits: z.boolean(),
      spec: z.object({ id: z.string(), number: z.string(), state: z.string() }).nullable(),
      firstAt: z.string(),
      lastAt: z.string(),
    }),
  ),
});
export type WakeUpsResponse = z.infer<typeof WakeUpsResponse>;

/** `GET /v1/projects/:slug/loops` (spec 042). */
export const LoopsResponse = z.object({
  /** What can be read in this project, with its figures. */
  measures: z.array(
    LoopMeasure.extend({
      source: z.enum(['audience', 'app', 'pono']),
      days: z.array(
        z.object({ days: z.number(), now: z.number().nullable(), before: z.number().nullable() }),
      ),
    }),
  ),
  /** What a tool that is not chosen here would give. */
  missing: z.array(z.object({ name: InBoth, tools: z.array(z.string()) })),
  /** Ready phrases on the measures of this project. */
  templates: z.array(LoopSentence.extend({ phrase: InBoth })),
  /** The other projects of the person, where the same phrase may be kept. */
  others: z.array(z.object({ slug: z.string(), name: z.string() })),
  loops: z.array(
    LoopSentence.extend({
      id: z.string(),
      phrase: InBoth,
      writtenIn: z.enum(['console', 'assistant']),
      paused: z.boolean(),
      last: z
        .object({
          at: z.string(),
          text: InBoth,
          result: z.enum(['quiet', 'met', 'unknown', 'small', 'early']),
        })
        .nullable(),
      firedAt: z.string().nullable(),
      /** « Tell me »: it waits to be seen. */
      waits: z.boolean(),
      spec: z.object({ id: z.string(), number: z.string(), state: z.string() }).nullable(),
    }),
  ),
  nextReadAt: z.string(),
});
export type LoopsResponse = z.infer<typeof LoopsResponse>;

export const MAX_GOAL_TRIES = 10;
/** A figure to reach (spec 043), with its two ways to stop. A share is written in percent. */
export const NewGoal = z.object({
  measure: z.string().min(3).max(80),
  target: z.number().min(0).max(1e12),
  days: z.literal(MEASURE_PERIODS),
  tries: z.number().int().min(1).max(MAX_GOAL_TRIES).default(3),
  /** The last day it may run, that day included. */
  until: z.iso.date(),
  ask: z.string().trim().max(MAX_LOOP_ASK).default(''),
  level: z.enum(LOOP_LEVELS).default('propose'),
  locale: z.enum(['fr', 'en']).default('fr'),
});
export type NewGoal = z.infer<typeof NewGoal>;
export const GoalLimits = NewGoal.pick({ tries: true, until: true });
export const GoalSentence = NewGoal.omit({ locale: true });
export type GoalSentence = z.infer<typeof GoalSentence>;
export { goalPhrase, reached, targetFits, valueText } from './goals.ts';

/**
 * What a running goal waits for: the person's word on the open spec, its release, its effect, a figure,
 * enough days measured, an answer to a failure, or the next daily reading. `follow` only follows.
 */
export const GOAL_WAITS = [
  'spec',
  'online',
  'effect',
  'figure',
  'early',
  'failure',
  /** The person cut the figures in the factory (spec 056). */
  'cut',
  /** A change made something worse: the person keeps it or takes it back (spec 074). */
  'choice',
  /** The change is being taken out of the code. */
  'undo',
  /** Too few visits to conclude anything. */
  'few',
  /** A fault online goes before the goal. */
  'fault',
  'next',
  'follow',
] as const;
export const GOAL_VERDICTS = ['better', 'same', 'worse', 'small'] as const;
export const GOAL_CHOICES = ['keep', 'undo'] as const;
export const GoalChoice = z.object({ choice: z.enum(GOAL_CHOICES) });

/** `GET /v1/projects/:slug/goals` (spec 043): the one that runs first. */
export const GoalsResponse = z.object({
  measures: LoopsResponse.shape.measures,
  missing: LoopsResponse.shape.missing,
  goals: z.array(
    GoalSentence.extend({
      id: z.string(),
      phrase: InBoth,
      writtenIn: z.enum(['console', 'assistant', 'pono']),
      unit: Measure.shape.unit,
      /** At the start, now (the last reading once ended), and the target, as they are read. */
      start: InBoth,
      now: InBoth,
      aim: InBoth,
      /** The same as numbers, for the curve; the target of a share is a share too (071). */
      curve: z.object({
        start: z.number().nullable(),
        tries: z.array(z.object({ number: z.number(), value: z.number().nullable() })),
        now: z.number().nullable(),
        aim: z.number(),
      }),
      outcome: z.enum(['reached', 'tries', 'date', 'stopped']).nullable(),
      endedAt: z.string().nullable(),
      /** Its end, or its failure, waits to be seen. */
      unseen: z.boolean(),
      waits: z.enum(GOAL_WAITS).nullable(),
      /** For `effect` and `early`: when it can be read. */
      waitsUntil: z.string().nullable(),
      /** What must not get worse (spec 074). */
      guards: z.array(
        z.object({
          measure: z.string(),
          says: InBoth,
          now: InBoth,
          state: z.enum(['ok', 'broken', 'unknown']),
        }),
      ),
      /** Under this much over the period, nothing is concluded. */
      least: z.object({ name: InBoth, value: z.number(), seen: z.number().nullable() }).nullable(),
      /** What it needs and the application does not count yet, and the spec that adds it (spec 076). */
      uncounted: z.array(InBoth),
      counting: z
        .object({ id: z.string(), number: z.string(), state: z.string(), online: z.boolean() })
        .nullable(),
      attempts: z.array(
        z.object({
          number: z.number(),
          title: z.string(),
          spec: z.object({ id: z.string(), number: z.string(), state: z.string() }).nullable(),
          /** When it was proposed. */
          at: z.string(),
          onlineAt: z.string().nullable(),
          before: InBoth,
          after: InBoth,
          measured: z.boolean(),
          /** Over how many days its effect is read: 30 when the first period had too few visits. */
          days: z.number(),
          verdict: z.enum(GOAL_VERDICTS).nullable(),
          /** The guard that got worse once it was online. */
          guard: z.object({ says: InBoth, before: InBoth, now: InBoth }).nullable(),
          choice: z.enum(['kept', 'undone']).nullable(),
          /** The person has to keep it or take it back. */
          asks: z.boolean(),
          undo: z
            .object({
              spec: z.object({ id: z.string(), number: z.string(), state: z.string() }).nullable(),
              /** The version before is served again. */
              wentBack: z.boolean(),
            })
            .nullable(),
        }),
      ),
      createdAt: z.string(),
    }),
  ),
  nextReadAt: z.string(),
});
export type GoalsResponse = z.infer<typeof GoalsResponse>;

const SkillText = z.object({ fr: z.string(), en: z.string() });
export const SKILL_FAMILIES = ['design', 'safety', 'features', 'ways'] as const;

/** `GET /v1/skills` (spec 038e): Pono's skills and the person's own. */
export const SkillsResponse = z.object({
  pono: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      family: z.enum(SKILL_FAMILIES),
      label: SkillText,
      about: SkillText,
      /** On in every project. */
      always: z.boolean(),
      files: z.number(),
    }),
  ),
  mine: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      description: z.string(),
      source: z.string().nullable(),
      files: z.number(),
      updatedAt: z.string(),
    }),
  ),
});
export type SkillsResponse = z.infer<typeof SkillsResponse>;

/** A path inside a skill's folder and nowhere else, readable by any system. */
export const isSkillPath = (path: string): boolean =>
  /^[\p{L}\p{N}._ @+()-]+(\/[\p{L}\p{N}._ @+()-]+)*$/u.test(path) &&
  path.length <= 200 &&
  !path.split('/').some((part) => /^\.+$/.test(part) || part.trim() !== part);

/** Text as it is; an image in base64 (spec 055). */
export const SkillFile = z.object({
  path: z.string(),
  content: z.string(),
  encoding: z.literal('base64').optional(),
});
export type SkillFile = z.infer<typeof SkillFile>;
export const SkillFilesResponse = z.object({ files: z.array(SkillFile) });
export type SkillFilesResponse = z.infer<typeof SkillFilesResponse>;

/** `POST /v1/skills/read`: a skill to read before it is kept, or the folders to choose from. */
export const SkillReading = z.object({
  choices: z.array(z.object({ folder: z.string(), name: z.string() })),
  skill: z
    .object({
      name: z.string(),
      description: z.string(),
      files: z.array(SkillFile),
      /** Files left out: neither text nor a picture an agent reads. */
      left: z.array(z.string()),
      source: z.string().nullable(),
    })
    .nullable(),
});
export type SkillReading = z.infer<typeof SkillReading>;

/** `GET /v1/skills/search`: what the public directory answers. */
export const SkillSearchResponse = z.object({
  found: z.array(z.object({ repository: z.string(), skill: z.string(), installs: z.number() })),
});
export type SkillSearchResponse = z.infer<typeof SkillSearchResponse>;

/** `GET /v1/projects/:slug/skills`: which skills are on, and why. */
export const ProjectSkillsResponse = z.object({
  skills: z.array(
    z.object({
      key: z.string(),
      on: z.boolean(),
      why: z.enum(['always', 'method', 'person']).nullable(),
    }),
  ),
});
export type ProjectSkillsResponse = z.infer<typeof ProjectSkillsResponse>;

/** `GET /v1/projects/:slug/handover`: whose each thing of a project is (spec 030). Never a value. */
export const HandoverResponse = z.object({
  repository: z.object({ name: z.string(), url: z.string() }).nullable(),
  databases: z.array(
    z.object({
      stage: z.enum(['production', 'staging']),
      owner: z.enum(['person', 'pono']),
      /** The person's own label for the account, and where they see the database there. */
      account: z.string().nullable(),
      page: z.string().nullable(),
    }),
  ),
  /** The databases stopped half-way to this account: taking them again finishes. */
  moving: z.object({ tool: z.string(), place: z.string(), account: z.string() }).nullable(),
  sites: z.array(
    z.object({
      stage: z.enum(['production', 'staging']),
      address: z.string(),
      account: z.string(),
    }),
  ),
  domain: z.object({ name: z.string(), inService: z.boolean() }).nullable(),
  /** The names of the application's keys, production ones apart. */
  keys: z.array(z.object({ name: z.string(), scope: z.enum(['development', 'production']) })),
  /** The accounts that can take the databases. */
  accounts: z.array(
    z.object({
      tool: z.string(),
      label: z.string(),
      places: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  ),
  /** This server can copy a database. */
  copies: z.boolean(),
});
export type HandoverResponse = z.infer<typeof HandoverResponse>;

/** The four places of a project, in the order the work goes round (spec 044). */
export const MAP_STAGES = ['build', 'test', 'online', 'watch'] as const;
/** `next`: chosen after the version that answers, so it serves from the next release on. */
export const MAP_STATES = ['used', 'next', 'paused', 'problem'] as const;
export const MapBlock = z.object({
  id: z.string(),
  /** What it does here. */
  role: z.enum([
    'agent',
    'code',
    'checks',
    'site',
    'database',
    'domain',
    'service',
    'tool',
    'pono',
    'loop',
    'goal',
  ]),
  /** For a tool: its category. */
  category: ToolCategory.nullable(),
  /** The brand, for its logo. */
  kind: z.string().nullable(),
  /** Null when the role says it all. */
  name: InBoth.nullable(),
  /** For a site: the tool that serves it, its name being its address. */
  via: z.string().nullable(),
  /** The person's own label for the account. */
  account: z.string().nullable(),
  atPono: z.boolean(),
  state: z.enum(MAP_STATES),
  /** For a loop and the goal: the block whose figures it reads; null when nothing gives them. */
  reads: InBoth.nullable(),
  /** Where the person sees it, or sets it. */
  url: z.string().nullable(),
});
export type MapBlock = z.infer<typeof MapBlock>;

/** `GET /v1/projects/:slug/map` (spec 044): what the project is really made of. */
export const MapResponse = z.object({
  stages: z.array(z.object({ key: z.enum(MAP_STAGES), blocks: z.array(MapBlock) })),
});
export type MapResponse = z.infer<typeof MapResponse>;

// Spec 039: several people on one project. What a member reads is composed field by field.
export const MemberRole = z.enum(['reader', 'contributor']);
export type MemberRole = z.infer<typeof MemberRole>;

/** `GET /v1/projects/:slug/people`, for the owner. */
export const PeopleResponse = z.object({
  members: z.array(
    z.object({ id: z.string(), login: z.string(), role: MemberRole, joinedAt: z.string() }),
  ),
  /** Not used yet; the link itself was shown once. */
  invites: z.array(z.object({ id: z.string(), role: MemberRole, expiresAt: z.string() })),
});
export type PeopleResponse = z.infer<typeof PeopleResponse>;

/** `GET /v1/invites/:token`: what a link invites to. */
export const InviteResponse = z.object({
  project: z.string(),
  owner: z.string(),
  role: MemberRole,
  /** The reader is the project's owner: nothing to accept. */
  own: z.boolean(),
});
export type InviteResponse = z.infer<typeof InviteResponse>;

const SharedProject = z.object({
  id: z.string(),
  name: z.string(),
  idea: z.string(),
  owner: z.string(),
  /** `operator`: who runs Pono, let in by the owner's request for help (spec 040). */
  role: z.enum([...MemberRole.options, 'operator']),
});
export const SharedProjectsResponse = z.object({ projects: z.array(SharedProject) });
export type SharedProjectsResponse = z.infer<typeof SharedProjectsResponse>;

export const SharedSpec = z.object({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  state: SpecResponse.shape.state,
  /** The owner's word is awaited; why (a limit, an error) stays with them. */
  waitsForOwner: z.boolean(),
  proposer: z.string().nullable(),
  updatedAt: z.string(),
});
export type SharedSpec = z.infer<typeof SharedSpec>;

export const SharedProjectResponse = z.object({
  project: SharedProject,
  /** Only for who runs Pono: what the owner asked. */
  help: z
    .object({
      reason: z.string(),
      expiresAt: z.string(),
      answer: z.string().nullable(),
      answeredAt: z.string().nullable(),
    })
    .nullable(),
  sites: z.array(z.object({ stage: z.enum(['production', 'staging']), address: z.string() })),
  specs: z.array(SharedSpec),
});
export type SharedProjectResponse = z.infer<typeof SharedProjectResponse>;

export const SharedSpecResponse = z.object({
  project: z.object({ id: z.string(), name: z.string() }),
  spec: SharedSpec.extend({
    request: z.string(),
    criteria: z.array(z.string()),
    tasks: z.array(z.string()),
    /** Its captures are at `/v1/shared/:project/works/:workId/proofs/:n`. */
    verdict: SpecVerdict.nullable(),
    /** What the review said once on staging. */
    summary: z.string().nullable(),
  }),
});
export type SharedSpecResponse = z.infer<typeof SharedSpecResponse>;

/** The plan without any link to the code host, nor the state of the owner's agents. */
export const SharedRoadmapResponse = z.object({
  readable: z.boolean(),
  roadmap: Roadmap.nullable(),
});
export type SharedRoadmapResponse = z.infer<typeof SharedRoadmapResponse>;

/** `GET /v1/projects/:slug/help`: the owner's request for help, and what was opened since. */
export const HelpResponse = z.object({
  help: z
    .object({
      reason: z.string(),
      askedAt: z.string(),
      expiresAt: z.string(),
      open: z.boolean(),
      answer: z.string().nullable(),
      answeredAt: z.string().nullable(),
      answeredBy: z.string().nullable(),
    })
    .nullable(),
  looks: z.array(
    z.object({
      at: z.string(),
      by: z.string(),
      what: z.enum(['project', 'plan', 'spec', 'works', 'work', 'capture']),
      /** The spec's number, or the first words of the work. */
      ref: z.string().nullable(),
    }),
  ),
});
export type HelpResponse = z.infer<typeof HelpResponse>;

/** `GET /v1/admin/help`: who asked for help and is still open to it. */
export const AdminHelpResponse = z.object({
  requests: z.array(
    z.object({
      project: z.string(),
      name: z.string(),
      owner: z.string(),
      reason: z.string(),
      askedAt: z.string(),
      expiresAt: z.string(),
      answered: z.boolean(),
    }),
  ),
});
export type AdminHelpResponse = z.infer<typeof AdminHelpResponse>;

/** A work as the operator reads it: cleaned, without the pull request nor the branch. */
export const HelpWork = WorkResponse.pick({
  id: true,
  agent: true,
  request: true,
  state: true,
  failure: true,
  stopReason: true,
  summary: true,
  createdAt: true,
  endedAt: true,
}).extend({
  delivery: z.enum(['delivering', 'nothing', 'failed', 'refused', 'pushed']).nullable(),
});
export type HelpWork = z.infer<typeof HelpWork>;
export const HelpWorksResponse = z.object({ works: z.array(HelpWork) });
export type HelpWorksResponse = z.infer<typeof HelpWorksResponse>;
export const HelpThreadResponse = z.object({
  project: z.object({ id: z.string(), name: z.string() }),
  work: HelpWork,
  items: z.array(WorkItemResponse),
  captures: z.array(z.string()),
});
export type HelpThreadResponse = z.infer<typeof HelpThreadResponse>;

/**
 * One thing on the board (spec 053): a spec, a work without a spec, or something else that waits for
 * the person. Its lane is where it stands, computed when someone looks; nobody files it by hand.
 */
export const BOARD_LANES = ['todo', 'doing', 'you', 'done', 'effect'] as const;
export const BoardCard = z.object({
  id: z.string(),
  lane: z.enum(BOARD_LANES),
  project: z.object({ slug: z.string(), name: z.string() }),
  number: z.string().nullable(),
  title: z.string(),
  specId: z.string().nullable(),
  workId: z.string().nullable(),
  /** Its full page, from the console's root. */
  path: z.string(),
  at: z.string().nullable(),
  by: SpecResponse.shape.proposedBy.nullable(),
  agent: CodingAgent.nullable(),
  /** To come: at a moment, behind another spec, or as soon as the agent is free. */
  start: z
    .object({
      at: z.string().nullable(),
      after: z.string().nullable(),
      /** The person cut the dates: only their word starts it (spec 056). */
      cut: z.boolean().default(false),
      /** It should have started and could not: why. */
      failure: z.string().nullable(),
    })
    .nullable(),
  /** Under way: what the agent does, in its own words when it said a step. */
  step: z
    .object({
      kind: z.enum(['build', 'verify', 'resumes', 'asked']),
      text: z.string().nullable(),
      at: z.string().nullable(),
    })
    .nullable(),
  /** Waiting for the person: the same item as in « À décider ». */
  waiting: WaitingResponse.shape.items.element
    .pick({ kind: true, verdict: true, resumesAt: true, held: true, from: true })
    .extend({ names: z.array(z.string()) })
    .nullable(),
  /** Delivered: part of the version people see. */
  online: z.boolean(),
  /** A try of a goal people see, whose effect is not read yet (071). */
  measuring: z.boolean(),
  /** A try of a goal whose effect was read. */
  effect: z
    .object({
      name: Measure.shape.name,
      unit: Measure.shape.unit,
      currency: Measure.shape.currency,
      better: Measure.shape.better,
      days: z.number(),
      target: z.number(),
      before: z.number().nullable(),
      after: z.number().nullable(),
      reached: z.boolean(),
    })
    .nullable(),
});
export type BoardCard = z.infer<typeof BoardCard>;
export const BoardResponse = z.object({ cards: z.array(BoardCard) });
export type BoardResponse = z.infer<typeof BoardResponse>;
