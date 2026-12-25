import type { Measure } from '@pono/contracts';
import type { SignedIn } from '@pono/platform';
import type { Category, Mode, Place, Scope } from './domain.ts';

export interface MeasurePeriod {
  from: Date;
  to: Date;
}
/** The figures of a period and of the one before, by the key of their measure; null: no figure. */
export interface MeasureReading {
  now: Record<string, number | null>;
  before: Record<string, number | null>;
  /** The first lines of a list, such as the pages most viewed. */
  tops: {
    key: string;
    name: { fr: string; en: string };
    rows: { name: string; value: number }[];
  }[];
}

/** A failure a person can act on; `code` is translated by the console. */
export type ToolProblem =
  /** The tool does not know this key. */
  | 'tool_key_refused'
  /** The key is known but lacks rights. */
  | 'tool_key_limited'
  /** A real key given for tests, or the reverse. */
  | 'tool_key_mode'
  /** An open door was tried, and the server wants a key. */
  | 'tool_key_needed'
  /** The access was ended at the server: the person signs in again. */
  | 'tool_sign_in_ended'
  /** The person said no on the server's page, or came back too late. */
  | 'tool_sign_in_refused'
  /** The server's sign-in page is not one Pono can use. */
  | 'tool_sign_in_unavailable'
  /** The tool's API is turned off (self-hosted). */
  | 'tool_api_off'
  /** Private, unencrypted or redirecting address. */
  | 'tool_address_refused'
  /** No usable answer. */
  | 'tool_unreachable';

export const TOOL_PROBLEMS: readonly ToolProblem[] = [
  'tool_key_refused',
  'tool_key_limited',
  'tool_key_mode',
  'tool_key_needed',
  'tool_sign_in_ended',
  'tool_sign_in_refused',
  'tool_sign_in_unavailable',
  'tool_api_off',
  'tool_address_refused',
  'tool_unreachable',
];

export interface ToolAccess {
  /** Two lines when the tool takes two values: name and password, or real key and test key. */
  key: string;
  /** The address of a self-hosted tool; null for a service with a single address. */
  address: string | null;
}

/** The only places of an account an agent may read: those of its project. */
export interface AgentScope {
  place: string | null;
  database: string | null;
}

/** One reading offered to the agent (spec 038f), written by Pono: never the tool's own words. */
export interface AgentTool {
  name: string;
  /** What it lets the agent read, in the console's words. */
  reads: string;
  /** The place it cannot do without; absent, it reads public pages. */
  needs?: keyof AgentScope;
  description: string;
  inputSchema: Record<string, unknown>;
  /** The call at the tool; the place comes from the scope alone. Null when an argument is wrong. */
  remote(
    args: Record<string, unknown>,
    scope: AgentScope,
  ): { name: string; arguments: Record<string, unknown> } | null;
}

/** The repository a site is built from, as the code host names it. */
export interface SiteRepository {
  provider: string;
  /** `owner/name`. */
  path: string;
  /** The address read with a key. */
  ssh: string;
  branch: string;
}

export interface DeployState {
  state: 'building' | 'ready' | 'failed';
  commit: string | null;
  /** What the host says of a failure, as it says it. */
  reason: string | null;
}

/**
 * Sites (spec 025): the host builds from the repository itself, with a key that reads this repository
 * only. `id` is the host's own name for the site, kept as given.
 */
export interface SiteHost {
  /** The files the repository must hold for this host to build it. */
  needs: readonly string[];
  /** Makes the reading key at the host; its public half goes to the code host. */
  key(access: ToolAccess, name: string): Promise<{ id: string; publicKey: string }>;
  /** An empty site: nothing is built before `deploy`. */
  create(
    access: ToolAccess,
    input: { name: string; place: string; keyId: string; repository: SiteRepository },
  ): Promise<{ id: string; address: string }>;
  /** Writes the application's variables, and removes those in `gone`. */
  variables(
    access: ToolAccess,
    id: string,
    values: Readonly<Record<string, string>>,
    gone: readonly string[],
  ): Promise<void>;
  /** Builds the branch as it is now; the id of this deployment. */
  deploy(
    access: ToolAccess,
    id: string,
    input: { keyId: string; repository: SiteRepository },
  ): Promise<string>;
  state(access: ToolAccess, id: string, deploy: string): Promise<DeployState>;
  /** Serves an earlier deployment again (spec 026); the id of the deployment to follow. */
  back(
    access: ToolAccess,
    id: string,
    to: { deploy: string; commit: string | null },
  ): Promise<string>;
  /** The last lines the running application wrote; absent when the host does not give them. */
  log?(access: ToolAccess, id: string): Promise<string>;
  /** The host calls Pono at the end of a deployment; absent, Pono follows it. */
  notices?: {
    ask(access: ToolAccess, id: string, to: { url: string; secret: string }): Promise<void>;
    genuine(body: string, headers: Headers, secret: string): boolean;
  };
  /** The person's own domain on a site (spec 029); absent when the host cannot. */
  domains?: {
    /** What to write where the domain is managed. `addresses`: where the site's own address leads. */
    records(
      access: ToolAccess,
      id: string,
      input: { names: readonly string[]; zone: string; addresses: readonly string[] },
    ): Promise<{ type: 'A' | 'CNAME'; name: string; value: string }[]>;
    /** The first name is the main one; the host's own `address` still answers. Codes `domain_…`. */
    set(
      access: ToolAccess,
      id: string,
      input: { names: readonly string[]; address: string },
    ): Promise<void>;
    /** Asks for the certificate; true once it is there, or comes with the next deployment. */
    secure(access: ToolAccess, id: string, names: readonly string[]): Promise<boolean>;
    clear(access: ToolAccess, id: string, input: { address: string }): Promise<void>;
  };
  /** Removes the site and its key; already gone counts as done. */
  remove(access: ToolAccess, made: { id: string | null; keyId: string | null }): Promise<void>;
}

/** A value for the application: the same everywhere, or one per version (absent: that one has none). */
export interface Given {
  value: string | Readonly<Partial<Record<Scope, string>>>;
  host?: string;
}

/** What a tool made or found for a project. */
export interface Opened {
  /** What the application receives, by the slots of `GIVES`; `host` is where that value may be sent. */
  values: Readonly<Record<string, Given>>;
  /** Where it really is, when that is not the place asked: a site just made. */
  place?: Place;
  /** Where the person sees the project there. */
  page?: string;
  /** What `close` needs to undo it. */
  issuedId?: string;
}
export interface Opening {
  open(
    access: ToolAccess,
    input: {
      name: string;
      place: string;
      /** The address everyone sees, once there is one. */
      domain: string | null;
      /** The person's sender, when the category asks for one. */
      sender: string | null;
    },
  ): Promise<Opened>;
  /** Undoes what `open` made. Absent: what is there is the person's and stays. Already gone is done. */
  close?(access: ToolAccess, issuedId: string): Promise<void>;
  /** What it gives is the account's own key: given again when that key is replaced. */
  holdsKey?: boolean;
  /**
   * Makes the tool call the application at `url`; answers its id there. Absent, or refused: the
   * person adds the address at the tool.
   */
  bell?: {
    set(access: ToolAccess, input: { scope: Scope; url: string }): Promise<string>;
    remove(access: ToolAccess, input: { scope: Scope; id: string }): Promise<void>;
  };
}

/** What an account answers when its key is tried. */
export interface ToolProbe {
  identity: string;
  places: Place[];
  modes?: Mode[];
  /** What a server says it can do, as it says it (spec 048). */
  gestures?: readonly Record<string, unknown>[];
}

/** One kind of tool Pono can use, as its adapter gives it. Errors carry a `ToolProblem` as `code`. */
export interface ToolHost {
  id: string;
  name: string;
  /** What it can do for a project; one account serves each (spec 045). */
  categories: readonly Category[];
  /** The person gives the address of their own server. */
  selfHosted: boolean;
  /** It also takes a name and a password: for the versions that make no key. */
  signIn?: boolean;
  /** It may ask no key at all (spec 048). */
  keyless?: boolean;
  /** It has a real key and one for tests; at least one is given. */
  testKey?: boolean;
  /** Where the key is made; for a self-hosted tool, a path added to its address. */
  keyPage: string;
  /** Tries the key: whose account it is, and where it can put things. */
  probe(access: ToolAccess): Promise<ToolProbe>;
  /**
   * A server a project's agent uses gesture by gesture, under the person's rules (spec 048). An error
   * with `sent` came after the call left: it may have been done.
   */
  server?: {
    call(
      access: ToolAccess,
      input: { gesture: string; arguments: Record<string, unknown> },
    ): Promise<{ text: string; failed: boolean }>;
    /** Signing in on the server's own page, for one that takes no key (spec 048b). */
    signIn?: {
      /** `asked` is kept sealed until the person is back. */
      begin(input: {
        address: string;
        state: string;
        redirect: string;
      }): Promise<{ url: string; asked: unknown }>;
      finish(input: { asked: unknown; code: string; iss: string | null }): Promise<SignedIn>;
      renew(signed: SignedIn): Promise<SignedIn>;
      end(signed: SignedIn): Promise<void>;
    };
  };
  /** Databases: taking one that Pono's account made for a project (spec 030). */
  databases?: {
    /** `offer` is what Pono's account gave. Code `database_not_allowed`: the plan has no room. */
    accept(access: ToolAccess, input: { id: string; offer: string; place: string }): Promise<void>;
    has(access: ToolAccess, input: { id: string; place: string }): Promise<boolean>;
    /** Where its owner sees it. */
    page(id: string): string;
  };
  /** What it opens for a project that chooses it, by category: the same contract for all (spec 045). */
  opens?: Partial<Record<Category, Opening>>;
  /** Audience (spec 041): the figures of a project's live application. */
  audience?: {
    measures: readonly Measure[];
    /** The figures of this site alone. */
    read(
      access: ToolAccess,
      input: { name: string; place: string; now: MeasurePeriod; before: MeasurePeriod },
    ): Promise<MeasureReading>;
  };
  /** Hosting: the sites Pono makes there for a project (spec 025). */
  sites?: SiteHost;
  /** What an agent may read through the tool's own MCP server (spec 038f). */
  agent?: { address: string; tools: readonly AgentTool[] };
}
