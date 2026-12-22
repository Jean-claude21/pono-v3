// The v2 → v3 migration (spec 033, D-046). Without flags it only writes the plan: it reads the v2
// inside a read-only transaction and the v3 as the system, and changes nothing. With
// `--apply --only=owner/repo,...` it imports the named repositories through the v3's own import
// route, as the console would. Run --apply only at the switchover (034), on the author's OK.
//
//   V2_DATABASE_URL=... DATABASE_URL=... npx tsx src/migrate-v2.ts
//   ... npx tsx src/migrate-v2.ts --apply --only=owner/repo --api=http://127.0.0.1:8788 --origin=https://...
import { createDatabase } from '@pono/platform';
import { chosen, migrationPlan, planLines } from './v2/plan.ts';
import { importThrough, readV2, readV3 } from './v2/read.ts';

const flag = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const v2Url = process.env.V2_DATABASE_URL;
const v3Url = process.env.DATABASE_URL;
if (!v2Url || !v3Url) {
  console.error('migrate-v2 needs V2_DATABASE_URL and DATABASE_URL');
  process.exit(1);
}
const v2 = createDatabase(v2Url);
const v3 = createDatabase(v3Url);
try {
  const { people, projects } = await readV2(v2);
  const plan = migrationPlan(people, projects, await readV3(v3));
  for (const line of planLines(plan)) console.log(line);
  if (process.argv.includes('--apply')) {
    const only = (flag('only') ?? '').split(',').filter(Boolean);
    const api = flag('api');
    const origin = flag('origin');
    if (!only.length || !api || !origin) {
      console.error('--apply needs --only=owner/repo,... --api=<v3 API> --origin=<public address>');
      process.exit(1);
    }
    for (const item of chosen(plan, only)) {
      const status = await importThrough(v3, { api, origin }, item.login, item.repository);
      console.log(`imported ${item.repository}: ${status}`);
    }
  }
} finally {
  await v2.end();
  await v3.end();
}
