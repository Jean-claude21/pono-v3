import { readingOf } from '@pono/contracts';
import type { InstructionsDeps } from '@pono/instructions';
import { figuresOf, pauseLoop, readable, removeLoop, writeLoop, type LoopsDeps } from '@pono/loops';
import { readMeasures, type MeasuresDeps } from '@pono/measures';
import { objectiveSheets, readObjective } from '@pono/objectives';
import { findProject } from '@pono/projects';
import { proposeSpec, type SpecsDeps } from '@pono/specs';
import { chosenTools, listTools, type ToolsDeps } from '@pono/tools';
import { startAsk, type WorkDeps } from '@pono/work';

type Means = Pick<
  InstructionsDeps,
  'db' | 'onWaiting' | 'onMoved' | 'wakeAt' | 'onFailure' | 'now'
> & {
  loops: LoopsDeps;
  measures: MeasuresDeps;
  tools: ToolsDeps;
  work: WorkDeps;
  specs: SpecsDeps;
};

const FAULTS = { id: 'pono:faults', name: { fr: 'Pannes', en: 'Faults' } };

/** The features a person's sentences rest on (spec 073), put together. */
export function instructionsOf({ loops, measures, tools, work, specs, ...own }: Means) {
  const deps: InstructionsDeps = {
    ...own,
    async around(person, slug) {
      const project = await findProject(own.db, person.id, slug);
      const [read, linked, chosen] = await Promise.all([
        readMeasures(measures, person, slug, 7),
        listTools(tools, person),
        chosenTools(tools, person.id, project.id),
      ]);
      const here = readable(read).map(({ id, name }) => ({ id, name }));
      const objective = project.frame?.objective;
      const planned = objective ? readObjective(objectiveSheets(), objective, 'fr') : null;
      // Before it is online, or before it tells them, the figures its goal will count.
      const later = [
        ...(planned?.counts ?? []).map((c) => ({ id: `app:${c.key}`, name: c.name })),
        FAULTS,
      ].filter((one) => !here.some((h) => h.id === one.id));
      const named = new Map(linked.kinds.map((k) => [k.id, k]));
      // A kind without a category is any server: the person's own name says which.
      const kindOf = (id: string) => (named.get(id)?.categories.length ? id : null);
      return {
        live: read.live,
        read: here.map((h) => h.id),
        measures: [...here, ...later],
        tools: [
          ...linked.kinds
            .filter((k) => k.categories.length > 0)
            .map((k) => ({ name: k.name, kind: k.id })),
          ...linked.accounts
            .filter((a) => !kindOf(a.kind))
            .map((a) => ({ name: a.label, kind: null })),
        ],
        linked: linked.accounts.map((a) => ({ id: a.id, kind: kindOf(a.kind), name: a.label })),
        chosen: chosen.map((c) => c.kind),
      };
    },
    ask: async (person, slug, input) => void (await startAsk(work, person, slug, input)),
    loops: {
      write: (person, slug, loop, writtenIn) => writeLoop(loops, person, slug, loop, writtenIn),
      pause: (person, slug, id, paused) => pauseLoop(loops, person, slug, id, paused),
      remove: (person, slug, id) => removeLoop(loops, person, slug, id),
    },
    async summary(person, slug, lang) {
      const read = await readMeasures(measures, person, slug, 7);
      return readable(read).flatMap((one) => {
        const { now, before } = figuresOf(read, one.id);
        return now === null
          ? []
          : [
              `${one.name[lang]}${lang === 'fr' ? '\u00a0' : ''}: ${readingOf(one, now, before)[lang]}`,
            ];
      });
    },
    propose: (person, slug, input, level) =>
      proposeSpec(specs, person, slug, input, 'instruction', undefined, level),
  };
  return deps;
}
