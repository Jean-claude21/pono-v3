import { Icon } from '@pono/design';
import type { ProjectSheetResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { STEP_LABEL } from '@/projects/labels.ts';

/** The steps Pono went through to create the project, and the one that failed (spec 005). */
export function StepsCard({
  project,
  steps,
}: Readonly<Pick<ProjectSheetResponse, 'project' | 'steps'>>) {
  return (
    <section className="box" aria-labelledby="steps">
      <header className="box-h">
        <h2 id="steps">{m.project_steps()}</h2>
        <span className="sp" />
        <Fold id="project.steps" title={m.project_steps()} />
      </header>
      <ol className="box-b steps-list">
        {steps.map((row) => {
          const failed = project.state === 'failed' && project.failedStep === row.step;
          return (
            <li key={row.step} className={row.done ? 'is-done' : failed ? 'is-failed' : undefined}>
              <Icon name={row.done ? 'i-check' : failed ? 'i-alert' : 'i-minus'} />
              {STEP_LABEL[row.step]()}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
