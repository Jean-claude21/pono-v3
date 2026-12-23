import { promises as system } from 'node:dns';
import { privateAddress } from './public-fetch.ts';

/** What the DNS says of a name; an empty list when it says nothing. */
export interface PublicDns {
  /** The domain this name belongs to, as its owner registered it; null when it does not exist. */
  zone(name: string): Promise<string | null>;
  /** The servers that answer for a domain: they tell who manages it. */
  servers(zone: string): Promise<string[]>;
  /** Read at the servers of the domain themselves when a zone is given: no cache in between. */
  read(name: string, zone?: string): Promise<{ a: string[]; aaaa: string[]; cname: string[] }>;
}

const none = () => [] as string[];
const plain = (names: string[]) => names.map((n) => n.toLowerCase().replace(/\.$/, ''));

export function publicDns(): PublicDns {
  const servers = async (zone: string) => plain(await system.resolveNs(zone).catch(none));
  /** A resolver that asks the domain's own servers; never one at a private address. */
  async function own(zone: string) {
    const names = (await servers(zone)).slice(0, 3);
    const found = await Promise.all(names.map((n) => system.resolve4(n).catch(none)));
    const addresses = found.flat().filter((ip) => !privateAddress(ip));
    if (!addresses.length) return null;
    const resolver = new system.Resolver({ timeout: 3000, tries: 2 });
    resolver.setServers(addresses);
    return resolver;
  }
  return {
    async zone(name) {
      const labels = name.split('.');
      for (let i = 0; i < labels.length - 1; i += 1) {
        const candidate = labels.slice(i).join('.');
        const known = await system.resolveSoa(candidate).then(
          () => true,
          () => false,
        );
        if (known) return candidate;
      }
      return null;
    },
    servers,
    async read(name, zone) {
      const from = (zone && (await own(zone))) || system;
      const [a, aaaa, cname] = await Promise.all([
        from.resolve4(name).catch(none),
        from.resolve6(name).catch(none),
        from.resolveCname(name).catch(none),
      ]);
      return { a, aaaa, cname: plain(cname) };
    },
  };
}
