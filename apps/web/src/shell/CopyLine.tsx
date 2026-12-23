import { useState } from 'react';
import * as m from '@/paraglide/messages.js';

/** A line to type elsewhere, exactly; `label` says which one to those who only hear the button. */
export function CopyLine({ text, label }: Readonly<{ text: string; label?: string }>) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard?.writeText(text).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  const said = copied ? m.agents_copied() : m.agents_copy();
  return (
    <div className="code-l">
      <span>{text}</span>
      <button
        type="button"
        className="btn ghost"
        onClick={copy}
        aria-label={label ? `${said} ${label}` : undefined}
      >
        {said}
      </button>
    </div>
  );
}
