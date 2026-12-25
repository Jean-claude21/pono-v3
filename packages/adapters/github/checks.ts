/** Where Pono puts the project's checks; the agent may never change this folder (rule `workflows` in work). */
export const CHECKS_PATH = '.github/workflows/checks.yml';

const HEAD = [
  '# Written by Pono when the project was created. The agent does not change it.',
  'name: checks',
  'on:',
  '  pull_request:',
  '    branches: [staging, main]',
  '  push:',
  '    branches: [staging, main]',
  'permissions:',
  '  contents: read',
  'concurrency:',
  '  group: checks-${{ github.ref }}',
  '  cancel-in-progress: true',
  'jobs:',
];
/** One job: install, then the scripts the project has. */
const job = (id: string, scripts: string) => [
  `  ${id}:`,
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 20',
  '    # A real Postgres for the tests that touch the database (they read TEST_DATABASE_URL).',
  '    services:',
  '      postgres:',
  '        image: postgres:17',
  '        env:',
  '          POSTGRES_PASSWORD: postgres',
  '        ports: ["5432:5432"]',
  '        options: >-',
  '          --health-cmd "pg_isready -U postgres" --health-interval 5s --health-timeout 5s --health-retries 10',
  '    env:',
  '      TEST_DATABASE_URL: postgres://postgres:postgres@localhost:5432/postgres',
  '    steps:',
  '      - uses: actions/checkout@v4',
  '      - name: Find the project',
  '        id: find',
  '        run: |',
  '          if [ ! -f package.json ]; then',
  '            echo "Nothing to check yet: no package.json."',
  '            echo "node=false" >> "$GITHUB_OUTPUT"',
  '            exit 0',
  '          fi',
  '          echo "node=true" >> "$GITHUB_OUTPUT"',
  '          if [ -f pnpm-lock.yaml ]; then echo "manager=pnpm" >> "$GITHUB_OUTPUT"',
  '          elif [ -f yarn.lock ]; then echo "manager=yarn" >> "$GITHUB_OUTPUT"',
  '          else echo "manager=npm" >> "$GITHUB_OUTPUT"; fi',
  "      - if: steps.find.outputs.node == 'true'",
  '        uses: actions/setup-node@v4',
  '        with:',
  '          node-version: lts/*',
  "      - if: steps.find.outputs.node == 'true'",
  '        name: Install',
  '        env:',
  '          MANAGER: ${{ steps.find.outputs.manager }}',
  '        run: |',
  '          corepack enable',
  '          case "$MANAGER" in',
  '            pnpm) pnpm install --frozen-lockfile ;;',
  '            yarn) yarn install --immutable || yarn install --frozen-lockfile ;;',
  '            *) if [ -f package-lock.json ]; then npm ci; else npm install; fi ;;',
  '          esac',
  "      - if: steps.find.outputs.node == 'true'",
  '        name: Lint, types, build and tests',
  '        env:',
  '          MANAGER: ${{ steps.find.outputs.manager }}',
  '        run: |',
  `          for script in ${scripts}; do`,
  `            body=$(node -p "(require('./package.json').scripts || {})['$script'] || ''")`,
  '            if [ -z "$body" ]; then echo "No $script script."; continue; fi',
  '            case "$body" in *"no test specified"*) echo "Default test script: skipped."; continue ;; esac',
  '            echo "::group::$script"',
  '            "$MANAGER" run "$script"',
  '            echo "::endgroup::"',
  '          done',
];

/**
 * The project's checks, written by Pono at creation (spec 013d, D-025). Generic: nothing to check in
 * an empty repository; with a package.json, install from the lockfile, then run lint, typecheck,
 * build and test when the project has them, with a Postgres service for the tests (spec 023b).
 * The tests follow their level (spec 050): in the same job when they block, in a job of their own
 * when they only warn, nowhere when they are off. The code must build in all three. The default `npm init` test script is skipped.
 */
export const checksWorkflow = (tests: 'off' | 'warn' | 'block' = 'block'): string =>
  [
    ...HEAD,
    ...job('checks', `lint typecheck build${tests === 'block' ? ' test' : ''}`),
    ...(tests === 'warn' ? job('tests', 'test') : []),
    '',
  ].join('\n');
