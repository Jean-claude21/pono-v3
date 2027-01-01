import type { GoalsDeps, Guard, Watch } from '@pono/goals';
import { objectiveSheets, readObjective } from '@pono/objectives';
import type { Database } from '@pono/platform';
import { frameOfProject } from '@pono/projects';

/** What the person told of their goal (specs 072, 074), as the result loop keeps it. */
export function toldGoals(db: Database): Required<Pick<GoalsDeps, 'watch' | 'planned' | 'counts'>> {
  const told = async (accountId: string, projectId: string) => {
    const project = await frameOfProject(db, accountId, projectId);
    const objective = project?.frame?.objective;
    const read = objective && readObjective(objectiveSheets(), objective, objective.lang);
    if (!project || !read) return null;
    const { measure, value } = read.sheet.rhythm.least;
    const counted = read.sheet.counts.find((c) => `app:${c.key}` === measure);
    const least: Watch['least'] = counted ? { measure, value, name: counted.name } : null;
    const guards = (kept: typeof read.guards, goal: string): Guard[] =>
      kept
        .filter((g) => g.measure !== goal)
        .map(({ measure, test, value, says }) => ({ measure, test, value, says }));
    return { slug: project.slug, objective, read, least, guards };
  };
  return {
    counts(measure) {
      const counted = objectiveSheets()
        .flatMap((sheet) => sheet.counts)
        .find((c) => `app:${c.key}` === measure);
      // The key is what ties the figure told to the goal: the agent reads it with the rest.
      return counted
        ? {
            name: counted.name,
            how: {
              fr: `${counted.how.fr} Clé\u00a0: ${counted.key}.`,
              en: `${counted.how.en} Key: ${counted.key}.`,
            },
          }
        : null;
    },
    async watch(accountId, projectId, measure) {
      const found = await told(accountId, projectId);
      if (!found) return null;
      const { read, least, guards } = found;
      // Another goal of the same sheet has its own guards; any other figure, those that were agreed.
      const other = read.sheet.goals.find((g) => g.measure === measure);
      const kept =
        other && other.id !== read.goal.id
          ? read.sheet.guards.filter((g) => other.guards.includes(g.id))
          : read.guards;
      return { guards: guards(kept, measure), least };
    },
    async planned(accountId, projectId) {
      const found = await told(accountId, projectId);
      // Said in their own words, a wish has no figure to aim at yet.
      if (!found || (found.objective.wish && !found.objective.goal)) return null;
      const { slug, objective, read, least, guards } = found;
      const { goal, sheet } = read;
      return {
        slug,
        measure: goal.measure,
        named: { name: goal.name, unit: goal.unit, better: goal.better },
        target: objective.target ?? goal.target,
        days: goal.days,
        tries: sheet.rhythm.tries,
        lang: objective.lang,
        guards: guards(read.guards, goal.measure),
        least,
      };
    },
  };
}
