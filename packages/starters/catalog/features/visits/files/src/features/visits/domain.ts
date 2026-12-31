/** Robots that say their name. Those that hide it are counted: nothing more is looked at to find them. */
const ROBOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|axios/i;

export const isRobot = (agent: string | null): boolean => !agent || ROBOT.test(agent);

/** One arrival from outside is one visit: neither a reload, nor a page opened from this very site. */
export function isArrival(page: { navigation: string; referrer: string; host: string }): boolean {
  if (page.navigation !== 'navigate') return false;
  return !URL.canParse(page.referrer) || new URL(page.referrer).host !== page.host;
}
