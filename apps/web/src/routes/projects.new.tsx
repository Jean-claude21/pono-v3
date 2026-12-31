import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane } from '@/shell/Tabs.tsx';
import { ImportForm } from '@/start/ImportForm.tsx';
import { Start } from '@/start/Start.tsx';
import { useStack } from '@/tools/useStack.ts';
import { useTools } from '@/tools/useTools.ts';

export const Route = createFileRoute('/projects/new')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  head: () => ({ meta: [{ title: `${m.projects_new()} · ${m.meta_title()}` }] }),
  component: NewProject,
});

type Mode = 'new' | 'import';

function NewProject() {
  const { viewer } = Route.useRouteContext();
  const [mode, setMode] = useState<Mode>('new');
  const { tools } = useTools();
  const { stack } = useStack();
  return (
    <Shell
      title={m.projects_new()}
      current="/projects"
      viewer={viewer}
      crumb={{ label: m.nav_projects(), href: '/projects' }}
      tabs={{
        items: [
          { key: 'new', label: m.project_mode_new() },
          { key: 'import', label: m.project_mode_import() },
        ],
        current: mode,
        onSelect: (key) => setMode(key as Mode),
      }}
    >
      <Pane on={mode === 'new'}>
        <Start tools={tools} stack={stack} />
      </Pane>
      {mode === 'import' ? <ImportForm tools={tools} stack={stack} /> : null}
    </Shell>
  );
}
