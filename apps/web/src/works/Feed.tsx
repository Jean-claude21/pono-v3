import { Icon } from '@pono/design';
import type { WorkItemResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { Markdown } from '@/works/Markdown.tsx';
import { spoken } from '@/works/spoken.ts';
import { clock, RULE_LABEL } from '@/works/labels.ts';

/** The feed of a work (spec 010), shared by the work page, the spec and the project's overview. */
type Item = WorkItemResponse['item'];
export type Line =
  | { key: string; at: string; kind: 'message' | 'thought'; text: string }
  | {
      key: string;
      at: string;
      kind: 'tool';
      title: string;
      status: string;
      /** The rule's decision on this command, when the agent asked. */
      policy?: { decision: 'allowed' | 'refused'; rule: string | null };
    }
  | { key: string; at: string; kind: 'plan'; entries: { content: string; status: string }[] }
  | { key: string; at: string; kind: 'other'; item: Item };

/**
 * The feed as a person reads it: the agent's words joined into paragraphs, each tool once with
 * its latest status, only the latest plan.
 */
export function linesOf(items: WorkItemResponse[]): Line[] {
  const lines: Line[] = [];
  const tools = new Map<string, Extract<Line, { kind: 'tool' }>>();
  let plan: Extract<Line, { kind: 'plan' }> | null = null;
  for (const { seq, at, item } of items) {
    const last = lines[lines.length - 1];
    if (item.kind === 'message' || item.kind === 'thought') {
      if (last && last.kind === item.kind) last.text += item.text;
      else lines.push({ key: `s${seq}`, at, kind: item.kind, text: item.text });
    } else if (item.kind === 'tool') {
      const id = item.id;
      const known = tools.get(id);
      if (known) {
        known.status = item.status;
        if (item.title) known.title = item.title;
      } else {
        const line = {
          key: `s${seq}`,
          at,
          kind: 'tool' as const,
          title: item.title || id,
          status: item.status,
        };
        tools.set(id, line);
        lines.push(line);
      }
    } else if (item.kind === 'plan') {
      if (plan) lines.splice(lines.indexOf(plan), 1);
      plan = {
        key: `s${seq}`,
        at,
        kind: 'plan',
        entries: item.entries,
      };
      lines.push(plan);
    } else if (item.kind === 'policy') {
      // Shown on the command it decided, when that command is in the feed.
      const tool = [...tools.values()].reverse().find((t) => t.title === item.title && !t.policy);
      if (tool) tool.policy = { decision: item.decision, rule: item.rule };
      else lines.push({ key: `s${seq}`, at, kind: 'other', item });
    } else if (item.kind !== 'stderr') {
      lines.push({ key: `s${seq}`, at, kind: 'other', item });
    }
  }
  return lines;
}

export function FeedLine({
  line,
  workId,
  ready,
  works = '/v1/works',
}: {
  line: Line;
  workId: string;
  ready: Set<string>;
  /** Where the captures are read: a member of Pono's help has their own door (spec 040). */
  works?: string;
}) {
  const time = <time dateTime={line.at}>{clock(line.at)}</time>;
  if (line.kind === 'message')
    return (
      <li className="wf-msg">
        {time}
        <i aria-hidden="true" />
        <Markdown text={spoken(line.text)} />
      </li>
    );
  if (line.kind === 'thought')
    return (
      // The agent's own notes, in its own language: for who chose Technique (076).
      <li className="wf-thought tech">
        {time}
        <i aria-hidden="true" />
        <div>
          <b>{m.work_thought()}</b>
          <Markdown text={line.text} />
        </div>
      </li>
    );
  if (line.kind === 'tool')
    return (
      <li
        className={
          line.policy?.decision === 'refused' ? 'wf-tool is-refused' : `wf-tool is-${line.status}`
        }
      >
        {time}
        <i aria-hidden="true" />
        <p>
          <span className="mono wf-cmd" title={line.title}>
            {line.title}
          </span>
          {line.policy ? (
            <small
              className={line.policy.decision === 'refused' ? 'wf-rule is-refused' : 'wf-rule'}
            >
              <Icon name={line.policy.decision === 'refused' ? 'i-shield' : 'i-check'} />
              {line.policy.decision === 'allowed'
                ? m.work_policy_allowed()
                : line.policy.rule && RULE_LABEL[line.policy.rule]
                  ? m.work_policy_refused_because({ rule: RULE_LABEL[line.policy.rule]!() })
                  : m.work_policy_refused()}
            </small>
          ) : null}
        </p>
      </li>
    );
  if (line.kind === 'plan')
    return (
      <li className="wf-plan">
        {time}
        <i aria-hidden="true" />
        <ul>
          {line.entries.map((entry, i) => (
            <li key={i} className={`is-${entry.status}`}>
              <Icon name={entry.status === 'completed' ? 'i-check' : 'i-minus'} />
              {entry.content}
            </li>
          ))}
        </ul>
      </li>
    );
  if (line.kind !== 'other') return null;
  const item = line.item;
  if (item.kind === 'policy') {
    const refused = item.decision === 'refused';
    return (
      <li className={refused ? 'wf-policy is-refused' : 'wf-policy'}>
        {time}
        <i aria-hidden="true" />
        <p>
          <b>
            <Icon name={refused ? 'i-shield' : 'i-check'} />
            {refused ? m.work_policy_refused() : m.work_policy_allowed()}
          </b>{' '}
          <span className="mono">{item.title}</span>
          {refused && item.rule && RULE_LABEL[item.rule] ? (
            <small>{RULE_LABEL[item.rule]!()}</small>
          ) : null}
        </p>
      </li>
    );
  }
  if (item.kind === 'step') {
    const src = `${works}/${workId}/captures/${encodeURIComponent(item.key)}`;
    return (
      <li className={`wf-step is-${item.source}`}>
        {time}
        <i aria-hidden="true" />
        <div className="wf-step-b">
          <p>
            <b>{item.source === 'commit' ? m.work_step_commit() : m.work_step_agent()}</b>{' '}
            {item.text}
          </p>
          {ready.has(item.key) ? (
            <a
              className="wf-shot"
              href={src}
              target="_blank"
              rel="noreferrer"
              title={m.work_capture_open()}
            >
              <img src={src} alt={m.work_capture_alt({ text: item.text })} loading="lazy" />
            </a>
          ) : (
            <small className="wf-shot-wait">{m.work_capture_wait()}</small>
          )}
        </div>
      </li>
    );
  }
  if (item.kind === 'link')
    return (
      <li className={item.state === 'down' ? 'wf-link is-down' : 'wf-link'}>
        {time}
        <i aria-hidden="true" />
        <p>{item.state === 'down' ? m.work_link_down() : m.work_link_up()}</p>
      </li>
    );
  if (item.kind === 'agent_exit')
    return (
      <li className="wf-link is-down">
        {time}
        <i aria-hidden="true" />
        <p>{m.work_agent_exit({ code: String(item.code ?? '?') })}</p>
      </li>
    );
  return null;
}
