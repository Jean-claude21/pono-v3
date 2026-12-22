import { createFileRoute, useRouter } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { AddSkill } from '@/skills/AddSkill.tsx';
import { mineLines, PonoSkills, ReadLink, SkillBox } from '@/skills/SkillLists.tsx';
import { useSkills } from '@/skills/useSkills.ts';

export const Route = createFileRoute('/skills/')({
  validateSearch: pageSearch,
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  head: () => ({ meta: [{ title: `${m.nav_skills()} · ${m.meta_title()}` }] }),
  component: Skills,
});

/** What the agent reads before working: Pono's skills, the person's, and how to add one (038e). */
function Skills() {
  const { viewer } = Route.useRouteContext();
  const router = useRouter();
  const at = usePageSearch(Route.useSearch());
  const { skills, failed } = useSkills();
  const items: PageTab[] = [
    { key: 'pono', label: m.skills_pono() },
    { key: 'mine', label: m.skills_mine(), count: skills?.mine.length ?? 0 },
    { key: 'add', label: m.skills_add() },
  ];
  const tab = tabOf(at.tab, items);
  const waiting = (
    <p className="box pg-empty" role="status">
      {failed ? m.error_network() : m.skills_loading()}
    </p>
  );
  return (
    <Shell
      title={m.nav_skills()}
      current="/skills"
      viewer={viewer}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
    >
      <Pane on={tab === 'pono'}>
        <p className="msg">{m.skills_intro()}</p>
        {skills ? (
          <div className="g-2">
            <PonoSkills
              id="skills"
              skills={skills}
              end={(line) => (
                <span className="sk-on">
                  {line.always ? <small>{m.skill_always()}</small> : null}
                  <ReadLink line={line} />
                </span>
              )}
            />
          </div>
        ) : (
          waiting
        )}
      </Pane>
      <Pane on={tab === 'mine'}>
        {!skills ? (
          waiting
        ) : skills.mine.length ? (
          <SkillBox
            id="skills-mine"
            title={m.skills_mine()}
            lines={mineLines(skills)}
            end={(line) => <ReadLink line={line} />}
          />
        ) : (
          <div className="box projects-empty">
            <p className="msg">{m.skills_none()}</p>
            <button type="button" className="btn pri" onClick={() => at.go({ tab: 'add' })}>
              {m.skill_add_one()}
            </button>
          </div>
        )}
      </Pane>
      <Pane on={tab === 'add'}>
        <p className="msg">{m.skills_add_intro()}</p>
        <AddSkill
          onAdded={(key) => void router.navigate({ to: '/skills/$key', params: { key } })}
        />
      </Pane>
    </Shell>
  );
}
