import { useId, useState } from 'react';
import { Icon } from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { problemText, readLabel } from './labels.ts';
import { send } from './useTools.ts';

/** What the project's agent may read at a linked tool, and the person's word on it (spec 038f). */
export function AgentReads({
  path,
  reads,
  on,
  onChanged,
}: Readonly<{ path: string; reads: string[]; on: boolean; onChanged: () => Promise<void> }>) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!reads.length) return null;
  const list = new Intl.ListFormat(getLocale()).format(reads.map(readLabel));

  async function turn(next: boolean) {
    setSaving(true);
    setProblem(null);
    const code = await send('PUT', path, { on: next });
    if (code) setProblem(code);
    await onChanged();
    setSaving(false);
  }

  return (
    <>
      <label className="terms" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={on}
          aria-busy={saving}
          onChange={(e) => (saving ? undefined : void turn(e.target.checked))}
        />
        <span>{m.tool_agent_reads({ list })}</span>
      </label>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{problemText(problem)}</span>
        </p>
      ) : null}
    </>
  );
}
