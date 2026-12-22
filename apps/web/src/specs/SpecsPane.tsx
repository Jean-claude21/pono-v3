import type { SpecListResponse, SpecResponse, WorkListResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { tabOf, Views } from '@/shell/Tabs.tsx';
import { gateNote, needsPerson, SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { RequestBox, type RequestDraft } from '@/specs/RequestBox.tsx';
import { WorksList } from '@/works/WorksList.tsx';

function SpecRow({ slug, spec }: Readonly<{ slug: string; spec: SpecResponse }>) {
  const note = gateNote(spec);
  // Its place in the list already says that it waits its turn.
  const ordinary = spec.gate === 'queued' && !spec.independent && !spec.askWaiting;
  return (
    <li>
      <a href={`/projects/${slug}/specs/${spec.id}`}>
        <span className="projects-name">
          <span className="mono spec-no">{spec.number}</span> {spec.title}
        </span>
        <span className={specStateClass(spec.state)}>
          <i aria-hidden="true" />
          {SPEC_STATE_LABEL[spec.state]()}
        </span>
        {note && !ordinary ? <span className="projects-idea">{note}</span> : null}
      </a>
    </li>
  );
}

/** The project's specs by what they ask of the person, and the works of the agent (spec 038b). */
export function SpecsPane({
  slug,
  list,
  works,
  view,
  onView,
  draft,
  onDraft,
}: Readonly<{
  slug: string;
  list: SpecListResponse;
  works: WorkListResponse | null;
  view: string | undefined;
  onView: (view: string) => void;
  draft: RequestDraft;
  onDraft: (next: RequestDraft) => void;
}>) {
  const groups = {
    decide: list.specs.filter(needsPerson),
    open: list.specs.filter(
      (s) => !needsPerson(s) && s.state !== 'on_staging' && s.state !== 'abandoned',
    ),
    done: list.specs.filter((s) => s.state === 'on_staging'),
    dropped: list.specs.filter((s) => s.state === 'abandoned'),
  };
  const items = [
    { key: 'decide', label: m.specs_to_decide(), count: groups.decide.length },
    { key: 'open', label: m.specs_view_open(), count: groups.open.length },
    { key: 'done', label: m.specs_view_done(), count: groups.done.length },
    { key: 'dropped', label: m.specs_view_dropped(), count: groups.dropped.length },
    { key: 'works', label: m.spec_works() },
  ];
  const current = tabOf(view, items);
  const specs = current === 'works' ? [] : groups[current as keyof typeof groups];
  return (
    <div className="g-main">
      <div className="g-col">
        <Views label={m.specs_views()} items={items} current={current} onSelect={onView} />
        {current === 'works' ? (
          <WorksList slug={slug} works={works?.works ?? []} />
        ) : specs.length ? (
          <ul className="projects works">
            {specs.map((spec) => (
              <SpecRow key={spec.id} slug={slug} spec={spec} />
            ))}
          </ul>
        ) : (
          <p className="box pg-empty">
            {!list.specs.length
              ? m.specs_empty()
              : current === 'decide'
                ? m.specs_none_decide()
                : m.specs_none()}
          </p>
        )}
      </div>
      <RequestBox
        id="specs-request"
        slug={slug}
        agents={list.agents}
        draft={draft}
        onDraft={onDraft}
      />
    </div>
  );
}
