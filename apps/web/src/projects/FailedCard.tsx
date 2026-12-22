import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@pono/design';
import type { ProjectSheetResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { PROJECT_PROBLEM, STEP_LABEL } from '@/projects/labels.ts';

/** Where the creation stopped, and the way to resume it (spec 005). */
export function FailedCard({ project }: Readonly<Pick<ProjectSheetResponse, 'project'>>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const reconnect = project.failure === 'reconnect_required';

  async function resume() {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${project.slug}/resume`).catch(
      () => null,
    );
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return setProblem(
        (PROJECT_PROBLEM[body?.error?.code ?? ''] ?? PROJECT_PROBLEM.host_failed!)(),
      );
    }
    await router.invalidate();
  }

  if (project.state !== 'failed' || !project.failedStep) return null;
  return (
    <div className="box">
      <div className="box-b agent-form">
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>
            {m.project_failed_at({ step: STEP_LABEL[project.failedStep]() })}{' '}
            {(PROJECT_PROBLEM[project.failure ?? ''] ?? PROJECT_PROBLEM.host_failed!)()}
          </span>
        </p>
        {problem ? <p className="err">{problem}</p> : null}
        <div className="acts">
          {reconnect ? (
            <a
              className="btn pri"
              href={`/auth/reconnect?next=${encodeURIComponent(`/projects/${project.slug}`)}`}
            >
              {m.project_reconnect()}
            </a>
          ) : null}
          <button
            type="button"
            className={reconnect ? 'btn' : 'btn pri'}
            onClick={resume}
            disabled={busy}
          >
            {busy ? m.project_resuming() : m.project_resume()}
          </button>
        </div>
        <p className="st-note">{m.project_resume_note()}</p>
      </div>
    </div>
  );
}
