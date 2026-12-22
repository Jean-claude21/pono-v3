import { useState } from 'react';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { workProblem } from '@/works/labels.ts';

/** Open the application of a spec's branch, running in the sandbox, in its own tab. */
export function usePreview(slug: string) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function open(spec: string) {
    setBusy(true);
    setProblem(null);
    // Opened before the request, so the browser lets the preview tab through.
    const tab = window.open('', '_blank');
    const response = await sendJson('POST', `/v1/projects/${slug}/sandbox/preview`, { spec }).catch(
      () => null,
    );
    const answer = (await response?.json().catch(() => null)) as {
      url?: string;
      error?: { code?: string };
    } | null;
    setBusy(false);
    if (response?.ok && answer?.url) {
      if (tab) tab.location.href = answer.url;
      else window.location.href = answer.url;
      return;
    }
    tab?.close();
    setProblem(response ? workProblem(answer?.error?.code) : m.error_network());
  }
  return { open, busy, problem };
}
