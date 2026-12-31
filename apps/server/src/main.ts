// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { CodingAgent } from '@pono/contracts';
import { serve } from '@hono/node-server';
import { accountsRoutes, providerAccessToken, type IdentityProvider } from '@pono/accounts';
import { devIdentity } from '@pono/adapter-dev-identity';
import { githubIdentity, publicArchives } from '@pono/adapter-github';
import { publicPackageRegistry } from '@pono/adapter-package-registry';
import { publicSkillDirectory } from '@pono/adapter-skills-directory';
import { libraryRoutes, projectSkillSet, type LibraryDeps } from '@pono/library';
import {
  goalsHeard,
  goalsRoutes,
  openGoals,
  readEffects,
  readMeasuring,
  runGoals,
  type GoalsDeps,
  startGoal,
} from '@pono/goals';
import {
  bellRoutes,
  bellsSettled,
  feedbackAddress,
  codeArrived,
  createBellsMemory,
  openArrivals,
  pruneArrivals,
  tally,
  wakeUpRoutes,
  type BellsDeps,
} from '@pono/bells';
import {
  goOnReading,
  instructionAnswered,
  instructionsNote,
  instructionsRoutes,
  openInstructions,
  runInstructions,
  type InstructionsDeps,
} from '@pono/instructions';
import { loopsRoutes, openLoops, runLoops, type LoopsDeps } from '@pono/loops';
import { figuresVariables, measuresRoutes, readMeasures, type MeasuresDeps } from '@pono/measures';
import { effectiveMethod } from '@pono/methods';
import { objectivesRoutes } from '@pono/objectives';
import {
  correctionPrompt,
  findingsOf,
  readFindings,
  readWeak,
  redGoesBack,
  setSteps,
  startingTests,
  startSteps,
  stepLevels,
  stepPrompt,
  STEPS,
  stepsRoutes,
  weakFindings,
  type StepsDeps,
} from '@pono/steps';
import { closeLoads, loadFinding, loadRoutes, testReleased, type LoadDeps } from '@pono/load';
import { keysRoutes } from '@pono/keys';
import { githubApp, githubRepositories } from '@pono/adapter-github';
import { coolifyTool } from '@pono/adapter-coolify';
import { monerooTool, stripeTool } from '@pono/adapter-payments';
import { posthogTool, umamiCloudTool, umamiTool } from '@pono/adapter-audience';
import { glitchtipTool, sentryTool } from '@pono/adapter-error-tracker';
import { neonTool, ownedBranches, ownedDatabases, ownedSnapshots } from '@pono/adapter-neon';
import { netlifyTool } from '@pono/adapter-netlify';
import {
  createProject,
  deleteProject,
  findProject,
  frameOfProject,
  projectsRoutes,
  resumeProject,
  type ProjectsDeps,
} from '@pono/projects';
import { agent37Sandboxes, HOST_MODEL } from '@pono/adapter-agent37';
import { claudeCodeRuntime } from '@pono/adapter-anthropic';
import { codexRuntime } from '@pono/adapter-openai';
import { openCodeRuntime } from '@pono/adapter-opencode';
import { browserCamera } from '@pono/adapter-browser';
import {
  openverseLibrary,
  publicImageFetcher,
  sharpCodec,
  workersAiGenerator,
} from '@pono/adapter-images';
import { imagesRoutes, listPhotos, type ImagesDeps } from '@pono/images';
import { autonomyRoutes, autonomyRules, plansCut, type AutonomyDeps } from '@pono/autonomy';
import {
  releaseSecrets,
  secretsChangedSince,
  secretsRoutes,
  type SecretsDeps,
} from '@pono/secrets';
import {
  inboxRoutes,
  notifyWaiting,
  releaseKey,
  sendSummaries,
  instructionKey,
  loopKey,
  askKey,
  goalKey,
  ringKey,
  signalKey,
  type InboxDeps,
} from '@pono/inbox';
import { dataLink, deleteAccount, privacyRoutes, type PrivacyDeps } from '@pono/privacy';
import { membersRoutes, type MembersDeps } from '@pono/members';
import { handoverRoutes, type HandoverDeps } from '@pono/handover';
import { mapRoutes, type MapDeps } from '@pono/map';
import { resendMailer, resendTool } from '@pono/adapter-resend';
import {
  chooseDatabase,
  stackDatabase,
  takeStack,
  openAsks,
  databaseAccess,
  forgetProjectTools,
  toolsRoutes,
  agentTools,
  answeredSpecs,
  anyServer,
  callAgentTool,
  projectHosting,
  problemOf,
  offeredMeasures,
  projectAudience,
  projectTracker,
  setBells,
  type ToolsDeps,
} from '@pono/tools';
import {
  checksEnded,
  createSignalsMemory,
  look,
  openSignals,
  signalMeasures,
  signalNoticeRoutes,
  signalsRoutes,
  faultyNow,
  signalsSettled,
  signalVariables,
  siteGone,
  siteLive,
  LOCK_FILE,
  watchSites,
  type SignalsDeps,
} from '@pono/signals';
import {
  goBackOn,
  callReleaseTool,
  failedReleases,
  forgetReleases,
  hostingNoticeRoutes,
  liveSince,
  onlineSince,
  specsOnline,
  liveSites,
  releaseMeasures,
  releaseMoved,
  releasesSettled,
  releasesRoutes,
  releaseTool,
  lookAtDomains,
  resumeDomains,
  resumeReleases,
  siteAddresses,
  siteExists,
  specAccepted,
  type ReleasesDeps,
} from '@pono/releases';
import {
  codeHostRoutes,
  continueWork,
  agentLimits,
  launchableAgents,
  mergePullRequest,
  releaseBranch,
  specLooksClosed,
  nextSpecBranch,
  projectBusy,
  pullRequestChecks,
  pullRequestFiles,
  startVerify,
  startStep,
  correctionsAllowed,
  startJudge,
  startReview,
  relayRoutes,
  resumeWorks,
  startWork,
  webSocketBridge,
  workRoutes,
  sandboxInstances,
  forgetProjectWork,
  worksOfSpec,
  type WorkDeps,
  refreshAppSecrets,
  projectFiles,
  stagingFile,
  stagingPaths,
} from '@pono/work';
import {
  checksFailed as specChecksFailed,
  checksPassed as specChecksPassed,
  pullRequestClosed,
  specsRoutes,
  stepAnswered,
  verdictGiven,
  decideSpec,
  listSpecs,
  proposeSpec,
  reviewGiven,
  workEnded,
  remarkReceived,
  requestsAnswered,
  replanSpecs,
  resumeQueues,
  wakeSpecs,
  type SpecsDeps,
  type SpecsSteps,
} from '@pono/specs';
import { connectorRoutes } from '@pono/connector';
import { roadmapRoutes } from '@pono/roadmap';
import {
  autoBench,
  benchJudged,
  benchRoutes,
  benchVerified,
  fingerprint,
  readReferences,
  type BenchDeps,
} from '@pono/bench';
import { skillFiles, skillNames } from '@pono/skills';
import {
  monitoringRoutes,
  recordIncident,
  type HealthCheck,
  type MonitoringDeps,
} from '@pono/monitoring';
import {
  AppError,
  bypassesRowLevelSecurity,
  createDatabase,
  type Database,
  createLogger,
  createPasses,
  createVault,
  databaseCopies,
  loadConfig,
  pingDatabase,
  publicDns,
  publicFetch,
} from '@pono/platform';
import { alarm } from './alarm.ts';
import { createApp } from './app.ts';
import { toldGoals } from './goals.ts';
import { instructionsOf } from './instructions.ts';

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
const github =
  config.PONO_GITHUB_CLIENT_ID && config.PONO_GITHUB_CLIENT_SECRET
    ? githubIdentity({
        clientId: config.PONO_GITHUB_CLIENT_ID,
        clientSecret: config.PONO_GITHUB_CLIENT_SECRET,
      })
    : undefined;
if (github) providers.push(github);
if (config.PONO_DEV_SIGN_IN === '1' && config.NODE_ENV !== 'production') {
  providers.push(devIdentity());
}

// Pono's database host, or the person's own account for the projects created with it (spec 038d).
const databaseHost =
  db && vault && config.PONO_DATABASE_HOST_TOKEN && config.PONO_DATABASE_HOST_ORG
    ? ownedDatabases(
        {
          apiKey: config.PONO_DATABASE_HOST_TOKEN,
          orgId: config.PONO_DATABASE_HOST_ORG,
          region: config.PONO_DATABASE_HOST_REGION,
        },
        (of) => databaseAccess({ db, vault }, of),
      )
    : undefined;

// Projects need the vault, the person's GitHub grant and Pono's database host (D-015).
const projects: ProjectsDeps | undefined =
  db && vault && github && databaseHost
    ? {
        db,
        vault,
        repositories: githubRepositories(),
        databases: databaseHost,
        repositoryToken: (accountId) => providerAccessToken(db, vault, github, accountId),
      }
    : undefined;
if (!projects) log.warn('projects cannot be created: vault, GitHub or database host missing');

// Pono's own errors are kept grouped (spec 013, D-023); without a database they are only logged.
const incident = (kind: string, code: string, error: unknown) => {
  const message = error instanceof Error ? error.message : String(error ?? '');
  log.warn(kind + ' failed', { code, reason: message || 'unknown' });
  if (db) void recordIncident(db, { kind, code, message });
};
const sandboxHost = config.PONO_SANDBOX_HOST_TOKEN
  ? agent37Sandboxes({
      apiKey: config.PONO_SANDBOX_HOST_TOKEN,
      region: config.PONO_SANDBOX_HOST_REGION,
    })
  : undefined;
const codeHost =
  config.PONO_CODE_HOST_APP_ID &&
  config.PONO_CODE_HOST_APP_KEY &&
  config.PONO_CODE_HOST_WEBHOOK_SECRET
    ? githubApp({
        appId: config.PONO_CODE_HOST_APP_ID,
        privateKey: Buffer.from(config.PONO_CODE_HOST_APP_KEY, 'base64').toString('utf8'),
        webhookSecret: config.PONO_CODE_HOST_WEBHOOK_SECRET,
      })
    : undefined;

// Sandboxes need the vault (the relay opens the person's connection) and the sandbox host (D-016).
// The images of the sites (spec 018b): photos, a free library, generation when configured.
const images: ImagesDeps | undefined = db
  ? {
      db,
      codec: sharpCodec(),
      fetcher: publicImageFetcher(),
      library: openverseLibrary(),
      ...(config.PONO_IMAGES_ACCOUNT_ID && config.PONO_IMAGES_TOKEN
        ? {
            generator: workersAiGenerator({
              accountId: config.PONO_IMAGES_ACCOUNT_ID,
              token: config.PONO_IMAGES_TOKEN,
            }),
          }
        : {}),
    }
  : undefined;

// « À décider » (spec 027): the list, and one e-mail per wait Pono creates when a mailer is set.
const inbox: InboxDeps | undefined = db
  ? {
      db,
      mailer:
        config.PONO_MAIL_KEY && config.PONO_MAIL_FROM
          ? resendMailer({ apiKey: config.PONO_MAIL_KEY, from: config.PONO_MAIL_FROM })
          : null,
      publicUrl: config.PONO_PUBLIC_URL,
      onFailure: (code, error) => incident('inbox', code, error),
      others: async (accountId) => [
        ...(await failedReleases({ db }, accountId)).map((r) => ({
          kind: 'release' as const,
          project: r.project,
          subject: r.address ? new URL(r.address).host : r.project.name,
          verdict: null,
          since: r.since,
          resumesAt: null,
          held: null,
          path: `/projects/${r.project.slug}?tab=app`,
          key: releaseKey(r.releaseId),
        })),
        ...(await openSignals({ db }, accountId)).map((s) => ({
          kind: 'signal' as const,
          project: { slug: s.slug, name: s.name },
          subject: [s.path === '/' ? null : s.path, s.message].filter(Boolean).join(' · '),
          verdict: null,
          since: s.since,
          resumesAt: null,
          held: null,
          path: `/projects/${s.slug}?tab=app#signals`,
          key: signalKey(s.id, s.since),
        })),
        ...(await openLoops({ db }, accountId)).map((l) => ({
          kind: 'loop' as const,
          project: { slug: l.slug, name: l.name },
          subject: l.subject,
          verdict: null,
          since: l.since,
          resumesAt: null,
          held: null,
          path: `/projects/${l.slug}?tab=goal#loops`,
          key: loopKey(l.id, l.since),
        })),
        ...(await openInstructions({ db }, accountId)).map((i) => ({
          kind: 'instruction' as const,
          project: { slug: i.slug, name: i.name },
          subject: i.subject,
          verdict: null,
          since: i.since,
          resumesAt: null,
          held: null,
          path: `/projects/${i.slug}?tab=goal#instructions`,
          key: instructionKey(i.id, i.since),
        })),
        ...(await openGoals({ db }, accountId)).map((g) => ({
          kind: 'goal' as const,
          project: { slug: g.slug, name: g.name },
          subject: g.subject,
          verdict: null,
          since: g.since,
          resumesAt: null,
          held: null,
          path: `/projects/${g.slug}?tab=goal#goals`,
          key: goalKey(g.id, g.since),
        })),
        ...(await openArrivals({ db }, accountId)).map((a) => ({
          kind: 'ring' as const,
          project: { slug: a.slug, name: a.name },
          subject: a.subject || a.name,
          verdict: null,
          since: a.since,
          resumesAt: null,
          held: null,
          path: `/projects/${a.slug}?tab=tools&view=wakes#arrivals`,
          key: ringKey(a.id, a.since),
        })),
        ...(await openAsks({ db }, accountId)).map((k) => ({
          kind: 'ask' as const,
          project: { slug: k.slug, name: k.name },
          subject: k.subject,
          verdict: null,
          since: k.since,
          resumesAt: null,
          held: null,
          path: `/projects/${k.slug}?tab=tools&view=tools#asks`,
          key: askKey(k.id),
        })),
      ],
      wakeAt: (at) => alarmClock.wakeAt(at),
      board: {
        online: (accountId) => specsOnline({ db }, accountId),
        effects: (accountId) => readEffects({ db }, accountId),
        measuring: (accountId) => readMeasuring({ db }, accountId),
        datesCut: (accountId) => plansCut(db, accountId),
      },
    }
  : undefined;

// The person's rights done by herself (spec 031): a copy of her data, the deletion of her account
// (each project as in 022b), the journal kept twelve months.
const privacy: PrivacyDeps | undefined = db
  ? {
      db,
      publicUrl: config.PONO_PUBLIC_URL,
      ...(projects
        ? {
            removeProject: (person, slug, repository) =>
              deleteProject(projects, person, slug, { confirm: slug, repository }),
          }
        : {}),
    }
  : undefined;

// The application's secrets (spec 021): sealed by the vault; a change is written into the running
// sandbox of the project.
const secrets: SecretsDeps | undefined =
  db && vault
    ? {
        db,
        vault,
        onChanged: async (project) => {
          if (work) await refreshAppSecrets(work, project);
        },
        onAsked: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
      }
    : undefined;

const camera = config.PONO_BROWSER_PATH
  ? browserCamera({ executablePath: config.PONO_BROWSER_PATH })
  : undefined;
const work: WorkDeps | undefined =
  db && vault && sandboxHost
    ? {
        db,
        vault,
        host: sandboxHost,
        bridge: webSocketBridge(),
        ...(images ? { images } : {}),
        ...(secrets ? { secrets } : {}),
        ...(camera ? { camera } : {}),
        ...(codeHost
          ? {
              changes: {
                mirrorsDir: config.PONO_MIRRORS_DIR,
                code: codeHost,
                ...(config.PONO_DATABASE_HOST_TOKEN
                  ? {
                      databases: ownedBranches({ apiKey: config.PONO_DATABASE_HOST_TOKEN }, (of) =>
                        databaseAccess({ db, vault }, of),
                      ),
                    }
                  : {}),
              },
            }
          : {}),
        runtimes: [
          claudeCodeRuntime(),
          codexRuntime(),
          ...(config.PONO_INCLUDED_USD_PER_PERSON ? [openCodeRuntime(HOST_MODEL)] : []),
        ],
        // The included agent's trial (spec 064): the sandbox host meters it and stops it.
        ...(config.PONO_INCLUDED_USD_PER_PERSON
          ? {
              included: {
                perPersonMicros: Math.round(config.PONO_INCLUDED_USD_PER_PERSON * 1_000_000),
                meter: sandboxHost.meter,
                monthTotal: sandboxHost.monthTotal,
                setCap: sandboxHost.setCap,
              },
            }
          : {}),
        skills: (accountId, projectId, proposed) =>
          projectSkillSet({ db }, accountId, projectId, proposed),
        onFailure: (code, error) => incident('work', code, error),
        relayUrl:
          config.PONO_RELAY_URL ?? `${config.PONO_PUBLIC_URL.replace(/\/$/, '')}/relay/model`,
      }
    : undefined;
if (!work) log.warn('sandboxes cannot be opened: vault or sandbox host missing');

// The skills of the person and of their projects (spec 038e).
const library: LibraryDeps | undefined = db
  ? {
      db,
      source: publicArchives(),
      directory: publicSkillDirectory(),
      // The method lives in the project's repository; unreadable now, Pono's base method speaks.
      proposed: async (_person, project) => {
        const files = work ? await projectFiles(work, project.id).catch(() => null) : null;
        return effectiveMethod(files?.texts.method).quality.skills;
      },
    }
  : undefined;

// The person's own accounts at outside services (spec 038d), one adapter per kind of tool.
const tools: ToolsDeps | undefined =
  db && vault && secrets
    ? {
        db,
        vault,
        secrets,
        hosts: [
          netlifyTool(),
          coolifyTool({ fetch: publicFetch }),
          neonTool(),
          resendTool(),
          glitchtipTool({ fetch: publicFetch }),
          sentryTool(),
          monerooTool({ fetch: publicFetch }),
          stripeTool({ fetch: publicFetch }),
          umamiTool({ fetch: publicFetch }),
          umamiCloudTool(),
          posthogTool(),
          anyServer({ fetch: publicFetch }),
        ],
        ...(databaseHost ? { offerDatabase: (id: string) => databaseHost.offer(id) } : {}),
        addresses: (projectId) => siteAddresses({ db }, projectId),
        liveHost: async (projectId) => (await liveSince({ db }, projectId))?.host ?? null,
        onAnswered: (projectId) => goOn({ projectId }),
        settled: async (projectId) => {
          if (await projectBusy({ db }, projectId)) throw new AppError('work_running', 409);
          await releasesSettled(db, projectId);
        },
        onAsked: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onFailure: (code, error) => incident('tools', code, error),
      }
    : undefined;
/** What the specs ask of the project's checks (spec 050). */
function specSteps(db: Database): SpecsSteps {
  const sessions = STEPS.flatMap((s) => (s.runs === 'session' ? [s] : []));
  const weakOf = (dependencies: string | null) =>
    dependencies === null ? null : readWeak(dependencies);
  return {
    levels: (projectId) => stepLevels(db, projectId),
    sessions: sessions.map((s) => ({
      id: s.id,
      dependencies: s.reads.includes('dependencies'),
      project: s.reads.includes('project'),
    })),
    prompt: (id, spec, { files, more, dependencies, project }) =>
      stepPrompt(
        sessions.find((s) => s.id === id)!,
        {
          spec,
          files,
          more,
          weak: weakOf(dependencies),
          project,
        },
      ),
    known: ({ dependencies }) => {
      const weak = weakOf(dependencies);
      return weak && weakFindings(weak);
    },
    read: readFindings,
    together: findingsOf,
    redGoesBack: (projectId, failed) => redGoesBack(db, projectId, failed),
    correction: correctionPrompt,
  };
}
/** One short token for one repository, given back at once. */
async function onRepository<T>(repository: string, act: (token: string) => Promise<T>): Promise<T> {
  const { token } = await codeHost!.repositoryToken(repository);
  try {
    return await act(token);
  } finally {
    await codeHost!.revoke(token);
  }
}
// The releases of a project, built by the host its person chose (spec 025).
const releases: ReleasesDeps | undefined =
  db && vault && tools && work && secrets && codeHost
    ? {
        db,
        vault,
        publicUrl: config.PONO_PUBLIC_URL,
        hosting: { of: (projectId) => projectHosting(tools, projectId) },
        onLive: async ({ accountId, projectId, stage }) => {
          if (load && stage === 'staging')
            await testReleased(load, { accountId, projectId }).catch((error) =>
              incident('load', 'load_not_started', error),
            );
          if (goals && stage === 'production')
            await startGoal(goals, { accountId, projectId }).catch((error) =>
              incident('goals', 'goal_not_started', error),
            );
          await setBells(tools, accountId, projectId);
        },
        load: async (projectId) => (load ? loadFinding(load, projectId) : null),
        code: {
          paths: (projectId) => stagingPaths(work, projectId),
          source: (repository) => codeHost.source(repository),
          addReadKey: (repository, title, key) => codeHost.addReadKey(repository, title, key),
          removeReadKey: (repository, id) => codeHost.removeReadKey(repository, id),
          ahead: (repository, served) =>
            onRepository(repository, (t) =>
              codeHost.ahead(t, repository, 'staging', served ?? 'main'),
            ),
          promote: (repository, input) =>
            onRepository(repository, (t) => codeHost.promote(t, repository, input)),
        },
        secrets: async (accountId, projectId, stage) => ({
          ...(await releaseSecrets(
            secrets,
            accountId,
            projectId,
            stage === 'production' ? 'production' : 'development',
          )),
          ...(stage === 'production' ? await feedbackVariable(accountId, projectId) : {}),
        }),
        changedKeys: (accountId, projectId, since) =>
          secretsChangedSince(secrets, accountId, projectId, 'production', since),
        databases: ownedSnapshots({ apiKey: config.PONO_DATABASE_HOST_TOKEN ?? '' }, (of) =>
          databaseAccess({ db, vault }, of),
        ),
        ask: async (person, slug, input, source) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          // The person's click is their word: the spec starts at once (D-019).
          return proposeSpec(specs, person, slug, { ...input, launch: true }, source);
        },
        dns: publicDns(),
        wakeAt: (at) => domainClock.wakeAt(at),
        visit: async (address) => (await publicFetch(address, { redirect: 'manual' })).status,
        ...(camera ? { capture: (address: string) => camera.capture(address) } : {}),
        onFailed: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onFailure: (code, error) => incident('releases', code, error),
      }
    : undefined;
/** Where the live site tells what people say of it (spec 074), when it has « Give feedback ». */
async function feedbackVariable(
  accountId: string,
  projectId: string,
): Promise<Record<string, string>> {
  if (!bells || !work) return {};
  const paths = await stagingPaths(work, projectId).catch(() => null);
  if (!paths?.includes('src/features/feedback/server.ts')) return {};
  const told = await frameOfProject(bells.db, accountId, projectId);
  const url = await feedbackAddress(
    bells,
    { id: projectId, accountId },
    told?.frame?.objective?.lang === 'en'
      ? 'Feedback from the application'
      : 'Avis laissés dans l’application',
  );
  return url ? { PONO_FEEDBACK_URL: url } : {};
}
// What breaks online (spec 028): told by the application, seen at the hour, or said by the checks.
// Its own alarm: with nothing wrong, it never wakes the database.
const signals: SignalsDeps | undefined =
  db && vault && releases && work
    ? {
        db,
        vault,
        publicUrl: config.PONO_PUBLIC_URL,
        memory: createSignalsMemory(),
        level: async (projectId) => (await autonomyRules({ db }, projectId, new Date())).production,
        propose: async (person, slug, input) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, input, 'production');
        },
        ask: releases.ask,
        paths: releases.code.paths,
        tracker: (projectId) => (tools ? projectTracker(tools, projectId) : Promise.resolve(null)),
        failedChecks: async (repository, branch) => {
          if (!codeHost) return [];
          const { failed, unstarted } = await onRepository(repository, (t) =>
            codeHost.ahead(t, repository, branch, branch),
          );
          const names = failed.filter((name) => !unstarted.includes(name));
          return names.length || !unstarted.length ? names : null;
        },
        visit: releases.visit,
        packages: {
          ...publicPackageRegistry(),
          lock: (projectId) => stagingFile(work, projectId, LOCK_FILE),
        },
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onMoved: releaseMoved,
        wakeAt: (at) => watchClock.wakeAt(at),
        onFailure: (code, error) => incident('signals', code, error),
      }
    : undefined;
// How Pono asks a live application for its own totals (spec 041b).
const ownFigures = config.PONO_SECRETS_KEY
  ? { pass: createPasses(config.PONO_SECRETS_KEY), fetch: publicFetch }
  : undefined;
// The figures of a project (spec 041): its audience tool's, and those Pono already has.
const measures: MeasuresDeps | undefined =
  db && tools && releases && signals && ownFigures
    ? {
        db,
        audience: (projectId) => projectAudience(tools, projectId),
        own: ownFigures,
        sources: [signalMeasures(signals), releaseMeasures(releases)],
        live: (projectId) => liveSince(releases, projectId),
        paths: releases.code.paths,
        problemOf,
        ask: releases.ask,
        onMoved: releaseMoved,
        onFailure: (code, error) => incident('measures', code, error),
      }
    : undefined;
// The phrases a person wrote on those figures (spec 042): read once a day, together; none, no alarm.
const loops: LoopsDeps | undefined =
  db && measures
    ? {
        db,
        figures: (person, slug, days) => readMeasures(measures, person, slug, days),
        offered: tools ? offeredMeasures(tools) : [],
        propose: async (person, slug, input, level) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, input, 'loop', undefined, level);
        },
        hears: async (projectId) =>
          (await autonomyRules({ db }, projectId, new Date())).listens.figure,
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onMoved: releaseMoved,
        wakeAt: (at) => loopsClock.wakeAt(at),
        onFailure: (code, error) => incident('loops', code, error),
      }
    : undefined;
const loopsClock = alarm(
  async () => (loops ? runLoops(loops) : null),
  (error) => incident('loops', 'loops_failed', error),
);
// A figure to reach, one spec at a time (spec 043): the same daily reading; no running goal, no alarm.
const goals: GoalsDeps | undefined =
  loops && releases
    ? {
        db: loops.db,
        figures: loops.figures,
        offered: loops.offered,
        ...(loops.hears ? { hears: loops.hears } : {}),
        propose: async (person, slug, input, level) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, input, 'goal', undefined, level);
        },
        onlineSince: (projectId, specIds) => onlineSince(releases, projectId, specIds),
        ...toldGoals(loops.db),
        faulty: (projectId) => faultyNow(loops, projectId),
        withdraw: async (person, slug, input, source) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, { ...input, launch: true }, source);
        },
        back: (person, slug, specId, source) => goBackOn(releases, person, slug, specId, source),
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onMoved: releaseMoved,
        wakeAt: (at) => goalsClock.wakeAt(at),
        onFailure: (code, error) => incident('goals', code, error),
      }
    : undefined;
const goalsClock = alarm(
  async () => (goals ? runGoals(goals) : null),
  (error) => incident('goals', 'goals_failed', error),
);
// What comes from outside (spec 049): issues, remarks on a pull request, any tool that rings.
const bells: BellsDeps | undefined =
  db && config.PONO_SECRETS_KEY
    ? {
        db,
        publicUrl: config.PONO_PUBLIC_URL,
        memory: createBellsMemory(),
        pass: createPasses(config.PONO_SECRETS_KEY),
        level: async (projectId) => (await autonomyRules({ db }, projectId, new Date())).level,
        propose: async (person, slug, input, from, level) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, input, from, undefined, level ?? undefined);
        },
        remark: async (event) => (specs ? remarkReceived(specs, event) : null),
        ...(codeHost
          ? {
              code: {
                mayWrite: (repository, login) =>
                  onRepository(repository, (t) => codeHost.mayWrite(t, repository, login)),
                lines: (repository, number, review) =>
                  onRepository(repository, (t) =>
                    codeHost.reviewLines(t, repository, number, review),
                  ),
                answer: (repository, issue, text) => codeHost.answerIssue(repository, issue, text),
              },
            }
          : {}),
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onMoved: releaseMoved,
        wakeAt: (at) => bellsClock.wakeAt(at),
        onFailure: (code, error) => incident('bells', code, error),
      }
    : undefined;
// Counts what rang again meanwhile, at the hour; with no ring, no alarm.
const bellsClock = alarm(
  async () => (bells ? tally(bells) : null),
  (error) => incident('bells', 'bells_tally', error),
);
if (work && bells && codeHost)
  work.onDelivery = (body, headers) => {
    const arrival = codeHost.arrival(body, headers);
    // The host waits ten seconds at most: it is answered first.
    if (arrival)
      void codeArrived(bells, arrival).catch((error) => incident('bells', 'code_arrival', error));
  };
/** The agent goes on once the person answered all it had asked at a server. */
async function goOn(of: { projectId: string } | { specId: string }): Promise<void> {
  if (!db || !specs) return;
  for (const id of await answeredSpecs(db, of)) await requestsAnswered(specs, id);
}
// The domains that wait for their records (spec 029); with none, no alarm.
const domainClock = alarm(
  async () => (releases ? lookAtDomains(releases) : null),
  (error) => incident('releases', 'domain_look', error),
);
const watchClock = alarm(
  async () => (signals ? look(signals) : null),
  (error) => incident('signals', 'watch_failed', error),
);
if (signals && releases)
  releases.watch = {
    variables: (accountId, projectId) => ({
      ...signalVariables(signals, accountId, projectId),
      ...(ownFigures ? figuresVariables(ownFigures, projectId) : {}),
    }),
    online: (site) => siteLive(signals, site),
    gone: (projectId) => siteGone(signals, projectId),
  };
if (work && signals) work.onBranchChecks = (event) => checksEnded(signals, event);
if (tools && releases) tools.siteExists = (projectId) => siteExists(releases, projectId);

// The agent reads the project's own places at these tools, never with the key (spec 038f), and its
// own test release (025).
if (work && tools)
  work.outside = {
    list: async (projectId, reads) => [
      ...(await agentTools(tools, projectId, reads)),
      ...(!reads && releases && (await projectHosting(tools, projectId))?.agentReads
        ? [releaseTool]
        : []),
    ],
    call: (projectId, name, args, reads) =>
      !reads && releases && name === releaseTool.name
        ? callReleaseTool(releases, projectId)
        : callAgentTool(tools, projectId, name, args, reads),
  };
if (projects)
  projects.testsOf = ({ starter, frame }) =>
    starter === 'app' ? startingTests(frame?.method?.id ?? null) : 'block';
if (projects && tools) {
  projects.ownDatabase = (person, project, choice) =>
    chooseDatabase(tools, person, project, choice);
  // The person's default tools (spec 046); a repository brought in already has its own.
  projects.stackDatabase = (person) => stackDatabase(tools, person);
  projects.onReady = async (person, project) => {
    if (db && project.starter === 'app')
      await startSteps(db, person, project, project.frame?.method?.id ?? null).catch((error) =>
        incident('steps', 'steps_not_kept', error),
      );
    if (project.origin === 'created')
      await takeStack(tools, person, project.slug).catch((error) =>
        incident('tools', 'stack_failed', error),
      );
  };
}

// Deleting a project first stops at a working agent, then removes its sandboxes and mirror (022b),
// and the keys made for it at the person's tools.
if (projects)
  projects.beforeDelete = async (input) => {
    if (work) await forgetProjectWork(work, input);
    if (releases) await forgetReleases(releases, input);
    if (tools) await forgetProjectTools(tools, input);
  };

// Taking a project back and leaving (spec 030): only what Pono runs itself is stopped.
const handover: HandoverDeps | undefined =
  db && vault && tools && secrets && releases
    ? {
        db,
        vault,
        publicUrl: config.PONO_PUBLIC_URL,
        tools,
        secrets,
        releases,
        ...(config.PONO_PG_DUMP_PATH
          ? {
              copies: databaseCopies({
                executable: config.PONO_PG_DUMP_PATH,
                onFailure: (error) => incident('handover', 'copy_failed', error),
              }),
            }
          : {}),
        beforeLeave: async (input) => {
          if (work) await forgetProjectWork(work, input);
          releases.watch?.gone(input.projectId);
        },
      }
    : undefined;

// What each project is really made of (spec 044): read from what is noted, nothing is called.
const map: MapDeps | undefined = handover && {
  db: handover.db,
  publicUrl: config.PONO_PUBLIC_URL,
  handover,
  code: 'github',
  agents: { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' },
};

// Specs drive works (spec 009); works tell specs when they end and when a pull request closes.
// Specs stopped by a usage limit (037), waiting for a window (035), and the summaries (036): one
// alarm, on the earliest.
const alarmClock = alarm(
  async () => {
    const next = [
      specs ? await wakeSpecs(specs) : null,
      inbox ? await sendSummaries(inbox) : null,
    ].flatMap((at) => (at ? [+at] : []));
    return next.length ? new Date(Math.min(...next)) : null;
  },
  (error) => incident('spec', 'alarm_failed', error),
);
const specs: SpecsDeps | undefined =
  db && work
    ? {
        db,
        onFailure: (code, error) => incident('spec', code, error),
        wakeAt: (at) => alarmClock.wakeAt(at),
        onStaging: async (projectId) => {
          if (signals) await signalsSettled(signals, projectId);
          if (bells) await bellsSettled(bells, projectId);
          if (goals) await goalsHeard(goals, projectId);
          if (releases) await specAccepted(releases, projectId);
        },
        onAbandoned: async (projectId) => {
          if (signals) await signalsSettled(signals, projectId);
          if (bells) await bellsSettled(bells, projectId);
        },
        autonomy: { rules: (projectId, at) => autonomyRules({ db }, projectId, at) },
        steps: specSteps(db),
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        work: {
          nextBranch: (projectId, request, taken) =>
            nextSpecBranch(work, projectId, request, taken),
          agents: (accountId) => launchableAgents(work, accountId),
          limits: (accountId) => agentLimits(work, accountId),
          busy: (projectId) => projectBusy(work, projectId),
          start: (person, slug, input, spec) =>
            startWork(work, person, slug, input, { branch: spec.branch, spec }),
          continue: (person, workId, prompt, spec, agent) =>
            continueWork(work, person, workId, { prompt }, spec, agent),
          merge: (projectId, number) => mergePullRequest(work, projectId, number),
          release: (projectId, branch) => releaseBranch(work, projectId, branch),
          looks: (specId, merged) => specLooksClosed(work, specId, merged),
          checks: (projectId, number) => pullRequestChecks(work, projectId, number),
          files: (projectId, number) => pullRequestFiles(work, projectId, number),
          verify: (person, input) => startVerify(work, person, input),
          step: (person, input) => startStep(work, person, input),
          corrections: (projectId, branch) => correctionsAllowed(work, projectId, branch),
          review: (person, input) => startReview(work, person, input),
          works: async (specId) =>
            (await worksOfSpec(db, specId)).map((w) => ({
              id: w.id,
              agent: w.agent,
              prompt: w.request,
              state: w.state,
              failure: w.failure,
              resetsAt: w.resetsAt,
              summary: w.summary,
              delivery: w.delivery,
              createdAt: w.createdAt,
              endedAt: w.endedAt,
            })),
        },
      }
    : undefined;
// Several people on one project (spec 039): members read and propose through their own doors.
const members: MembersDeps | undefined = db
  ? {
      db,
      publicUrl: config.PONO_PUBLIC_URL,
      specs,
      roadmap: { db, specs, work },
      mailer: inbox?.mailer ?? null,
      onFailure: (code, error) => incident('members', code, error),
    }
  : undefined;
const autonomy: AutonomyDeps | undefined = db
  ? {
      db,
      onChanged: async (projectId) => {
        if (specs) await replanSpecs(specs, projectId);
        if (signals) await signalsSettled(signals, projectId);
        if (bells) await bellsSettled(bells, projectId);
      },
    }
  : undefined;
// The checks between the build and the person's decision (spec 050).
const steps: StepsDeps | undefined = db
  ? {
      db,
      ...(projects
        ? {
            onTests: async (person, repository, level) =>
              projects.repositories.pipeline(
                await projects.repositoryToken(person.id),
                repository,
                'staging',
                level,
              ),
          }
        : {}),
    }
  : undefined;
// How many visitors at once the test release holds (spec 051); never the one everyone sees.
const load: LoadDeps | undefined =
  db && releases
    ? {
        db,
        address: async (projectId) =>
          (await siteAddresses(releases, projectId)).development ?? null,
        open: (url) => publicFetch(url, { redirect: 'manual' }),
        level: async (projectId) => (await stepLevels(db, projectId)).load ?? 'off',
        propose: async (person, slug, input) => {
          if (!specs) throw new AppError('sandbox_unconfigured', 503);
          return proposeSpec(specs, person, slug, input, 'check');
        },
        onFailure: (code, error) => incident('load', code, error),
      }
    : undefined;
// The quality bench (spec 024): reference applications rebuilt and judged blind when the skills change.
const bench: BenchDeps | undefined =
  db && work && specs && projects
    ? {
        db,
        references: readReferences(),
        fingerprint: fingerprint(skillFiles(skillNames(), '').files),
        auto: config.PONO_BENCH === 'auto',
        ensureProject: async (person, reference, slug) => {
          const found = await findProject(db, person.id, slug).catch(() => null);
          const project = found
            ? await resumeProject(projects, person, slug)
            : await createProject(projects, person, {
                name: slug,
                idea: reference.idea,
                starter: 'app',
              });
          // Measured on what the agent delivers by itself: no check sends it back.
          if (!found && steps)
            await setSteps(steps, person, slug, {
              levels: { look: 'warn', safety: 'off', second: 'off' },
            });
          if (project.state !== 'ready') {
            throw Object.assign(new Error('bench project not ready'), {
              code: project.failure ?? 'project_not_ready',
            });
          }
          return project.slug;
        },
        launchSpec: (person, slug, input) =>
          proposeSpec(
            specs,
            person,
            slug,
            { ...input, agent: CodingAgent.parse(config.PONO_BENCH_AGENT), launch: true },
            'console',
          ),
        abandonSpec: async (person, specId) =>
          void (await decideSpec(specs, person, specId, { answer: 'abandon' }, 'console')),
        judge: (person, input) => startJudge(work, person, input),
        onFailure: (code, error) => incident('bench', code, error),
      }
    : undefined;
if (work && specs) {
  work.onWorkEnded = async (ended) => {
    await workEnded(specs, ended);
    if (ended.specId) await goOn({ specId: ended.specId });
  };
  work.onPullRequestClosed = (event) => pullRequestClosed(specs, event);
  work.onVerified = async (verified) => {
    await verdictGiven(specs, verified);
    await goOn({ specId: verified.specId });
    if (bench) await benchVerified(bench, verified);
  };
  work.onStep = async (answered) => {
    await stepAnswered(specs, answered);
    await goOn({ specId: answered.specId });
  };
  work.onJudged = async (judged) => {
    if (bench) await benchJudged(bench, judged);
  };
  work.onReviewed = (reviewed) => reviewGiven(specs, reviewed);
  work.onChecksFailed = (event) => specChecksFailed(specs, event);
  // Green on a spec's branch: what only waited for it reaches staging (spec 057).
  const branchEnded = work.onBranchChecks;
  work.onBranchChecks = async (event) => {
    await branchEnded?.(event);
    if (!event.red) await specChecksPassed(specs, event);
  };
}

// The sentences of a person (spec 073): what to follow, to use, to always do.
const instructions: InstructionsDeps | undefined =
  loops && measures && tools && work && specs
    ? instructionsOf({
        db: loops.db,
        loops,
        measures,
        tools,
        work,
        specs,
        onWaiting: async (event) => (inbox ? notifyWaiting(inbox, event) : undefined),
        onMoved: releaseMoved,
        wakeAt: (at) => instructionsClock.wakeAt(at),
        onFailure: (code, error) => incident('instructions', code, error),
      })
    : undefined;
const instructionsClock = alarm(
  async () => (instructions ? runInstructions(instructions) : null),
  (error) => incident('instructions', 'instructions_failed', error),
);
if (work && instructions) {
  const { db: own } = instructions;
  work.instructions = (projectId) => instructionsNote(own, projectId);
  work.onAsked = (answer) => instructionAnswered(instructions, answer);
  work.onFree = (projectId) => goOnReading(instructions, projectId);
}

// Monitoring: health checked when the administrator looks, never on a timer (D-023).
const monitoring: MonitoringDeps | undefined = db
  ? {
      db,
      checks: [
        {
          name: 'database',
          check: async () => {
            if (!(await pingDatabase(db))) throw new Error('down');
          },
        },
        ...(sandboxHost
          ? [
              {
                name: 'sandbox_host',
                check: async () => void (await sandboxHost.monthSpend(new Date())),
              } satisfies HealthCheck,
            ]
          : []),
        ...(codeHost
          ? [{ name: 'code_host', check: () => codeHost.check() } satisfies HealthCheck]
          : []),
        ...(databaseHost
          ? [{ name: 'database_host', check: () => databaseHost.check() } satisfies HealthCheck]
          : []),
      ] as HealthCheck[],
      spend: sandboxHost
        ? {
            monthSpend: (now) => sandboxHost.monthSpend(now),
            monthlyCapMicros: Math.round(config.PONO_SANDBOX_MONTHLY_CAP_USD * 1_000_000),
          }
        : undefined,
      databases: databaseHost,
      instances: () => sandboxInstances(db),
    }
  : undefined;

const app = createApp(
  db
    ? {
        pingDatabase: () => pingDatabase(db),
        onUnexpected: (error, route) => incident('api', route, error),
        features: [
          accountsRoutes({
            db,
            providers,
            adminLogins: config.PONO_ADMIN_LOGINS,
            signInLogins: config.PONO_SIGN_IN_LOGINS,
            publicUrl: config.PONO_PUBLIC_URL,
            log,
            vault,
          }),
          keysRoutes({ db, vault, publicUrl: config.PONO_PUBLIC_URL }),
          projectsRoutes({ db, deps: projects, publicUrl: config.PONO_PUBLIC_URL }),
          objectivesRoutes({
            db,
            publicUrl: config.PONO_PUBLIC_URL,
            ...(specs
              ? {
                  mockup: {
                    project: (person, slug) => findProject(db, person.id, slug),
                    asked: async (person, slug) =>
                      (await listSpecs(specs, person, slug)).length > 0,
                    photos: async (person, slug) =>
                      images ? (await listPhotos(images, person, slug)).photos.length : 0,
                    launch: (person, slug, spec) =>
                      proposeSpec(specs, person, slug, { ...spec, launch: true }, 'console'),
                  },
                }
              : {}),
          }),
          workRoutes({ db, deps: work, publicUrl: config.PONO_PUBLIC_URL }),
          relayRoutes({ deps: work }),
          codeHostRoutes({ deps: work }),
          specsRoutes({ db, deps: specs, publicUrl: config.PONO_PUBLIC_URL }),
          roadmapRoutes({ deps: { db, specs, work }, publicUrl: config.PONO_PUBLIC_URL }),
          ...(images ? [imagesRoutes({ deps: images, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(autonomy
            ? [autonomyRoutes({ deps: autonomy, publicUrl: config.PONO_PUBLIC_URL })]
            : []),
          ...(steps ? [stepsRoutes({ deps: steps, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(load ? [loadRoutes({ deps: load, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(secrets ? [secretsRoutes({ deps: secrets, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(library ? [libraryRoutes({ deps: library, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(tools ? [toolsRoutes({ deps: tools, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(releases
            ? [
                releasesRoutes({ deps: releases, publicUrl: config.PONO_PUBLIC_URL }),
                hostingNoticeRoutes({ deps: releases }),
              ]
            : []),
          ...(members ? [membersRoutes({ deps: members })] : []),
          ...(handover ? [handoverRoutes({ deps: handover })] : []),
          ...(map ? [mapRoutes(map)] : []),
          ...(signals
            ? [
                signalsRoutes({ deps: signals, publicUrl: config.PONO_PUBLIC_URL }),
                signalNoticeRoutes({ deps: signals }),
              ]
            : []),
          ...(bells ? [wakeUpRoutes({ deps: bells }), bellRoutes({ deps: bells })] : []),
          ...(goals ? [goalsRoutes({ deps: goals, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(loops ? [loopsRoutes({ deps: loops, publicUrl: config.PONO_PUBLIC_URL })] : []),
          ...(instructions
            ? [instructionsRoutes({ deps: instructions, publicUrl: config.PONO_PUBLIC_URL })]
            : []),
          ...(measures
            ? [measuresRoutes({ deps: measures, publicUrl: config.PONO_PUBLIC_URL })]
            : []),
          ...(inbox ? [inboxRoutes({ deps: inbox })] : []),
          ...(privacy
            ? [
                privacyRoutes({
                  deps: privacy,
                  onPruned: (lines, error) => {
                    if (error) return incident('privacy', 'journal_prune_failed', error);
                    log.info('journal pruned', { lines });
                    if (bells)
                      pruneArrivals(bells).catch((failed) =>
                        incident('bells', 'bells_prune', failed),
                      );
                  },
                }),
              ]
            : []),
          ...(monitoring ? [monitoringRoutes({ db, deps: monitoring })] : []),
          ...(bench ? [benchRoutes({ db, deps: bench })] : []),
          connectorRoutes({
            deps: {
              db,
              projects,
              specs,
              work,
              images,
              secrets,
              tools,
              library,
              releases,
              signals,
              measures,
              onRefused: (tool, code) => log.info('tool refused', { tool, code }),
              loops,
              instructions,
              goals,
              bells,
              handover,
              map,
              members,
              inbox,
              autonomy,
              steps,
              load,
              ...(privacy
                ? {
                    privacy: {
                      link: (person) => dataLink(privacy, person.id),
                      deleteAccount: (person, input) => deleteAccount(privacy, person, input),
                    },
                  }
                : {}),
            },
            publicUrl: config.PONO_PUBLIC_URL,
            // ChatGPT passes a file the person attached when the tool names that argument.
            toolMeta: { add_photo: { 'openai/fileParams': ['file'] } },
          }),
        ],
      }
    : {},
);

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('pono server listening', { port, providers: providers.map((p) => p.id) });
  // Works left running by the previous process are reattached once (no polling afterwards).
  if (work) {
    resumeWorks(work)
      .then(async (resumed) => {
        log.info('works resumed', resumed);
        // Then queues stopped by a failed start go on (spec 024d), once.
        if (specs) log.info('queues resumed', { projects: await resumeQueues(specs) });
        // And the specs whose usage limit lifted meanwhile; the alarm is set for the others (037).
        await alarmClock.ring();
      })
      .catch((error) =>
        log.warn('works not resumed', {
          reason: error instanceof Error ? error.message : 'unknown',
        }),
      );
  }
  if (load) closeLoads(load).catch((error) => incident('load', 'load_close', error));
  // Releases under way when the previous process stopped (025), once.
  if (releases)
    resumeReleases(releases).then(
      (count) => log.info('releases resumed', { count }),
      (error) => incident('releases', 'release_resume', error),
    );
  if (releases)
    resumeDomains(releases).then(
      (count) => log.info('domains resumed', { count }),
      (error) => incident('releases', 'domain_resume', error),
    );
  // The sites people see, read once; from then on, opened at the hour without the database (028).
  if (releases && signals)
    liveSites(releases)
      .then((sites) => watchSites(signals, sites))
      .then(
        (count) => log.info('sites watched', { count }),
        (error) => incident('signals', 'watch_start', error),
      );
  // The loops written by people: a daily reading missed meanwhile is done now, the next one planned (042).
  if (loops) void loopsClock.ring();
  if (goals) void goalsClock.ring();
  if (instructions) void instructionsClock.ring();
  // New skills start a bench pass once, when PONO_BENCH=auto (spec 024); never on a timer.
  if (bench) {
    autoBench(bench).then(
      (result) => log.info('bench at start', { result }),
      (error) =>
        log.warn('bench not started', {
          reason: error instanceof Error ? error.message : 'unknown',
        }),
    );
  }
});
