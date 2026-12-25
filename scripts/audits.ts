// Lighthouse and pa11y on the landing pages. `bun run check --web` runs all of them after the quick gates. CI splits them
// over several runners instead (.github/workflows/web.yml): `bun scripts/audits.ts --shard 1/8`, on a build already in
// dist/. One page at a time on each machine either way, since the performance floor is 100. Run on its own it records
// nothing in perf/last-run.json: it has not run the quick gates, so it may not stand in for them before a push or a deploy.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHROME } from './chrome';
import { freePort, serve } from './servers';
import { shardOf } from './shard';

const root = join(import.meta.dir, '..');
export const PAGES = ['', 'en/', 'stationer/', 'en/stations/', 'kymlinge/', 'en/kymlinge/', 'natet/', 'en/network/', 'forarlage/', 'en/driver-mode/', 'konst/', 'en/art-walk/', 'pendeltag/', 'en/commuter-trains/', 'tvarbanan/', 'en/tvarbanan/'];
/** The floor for every page. */
const LIMITS = { performance: 100, accessibility: 100, seo: 100, 'best-practices': 90, pa11yErrors: 0 };

// Both use the installed Chrome rather than one they download: on Ubuntu's runners only the installed one is let
// through AppArmor to its sandbox, and the one Puppeteer fetches dies with "No usable sandbox".
const env = { ...process.env, CHROME_PATH: CHROME, PUPPETEER_EXECUTABLE_PATH: CHROME };
/** Runs Lighthouse on `url` into `out`: whether it did. */
const lighthouse = async (url: string, out: string) => (await Bun.spawn(['bunx', 'lighthouse', url, '--only-categories=performance,accessibility,best-practices,seo', '--output=json', `--output-path=${out}`, '--chrome-flags=--headless=new', '--quiet'], { cwd: root, env, stdout: 'ignore', stderr: 'inherit' }).exited) === 0 && existsSync(out);

/** One Lighthouse run of `url`: its scores, or null when it did not run. */
async function measure(url: string, out: string): Promise<Record<string, number> | null> {
  if (!(await lighthouse(url, out))) return null;
  const result = await Bun.file(out).json() as { categories: Record<string, { score: number }> };
  const scores = Object.fromEntries(Object.keys(LIMITS).filter((name) => name !== 'pa11yErrors').map((name) => [name, Math.round((result.categories[name]?.score ?? 0) * 100)]));
  console.log(`  ${Object.entries(scores).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  return scores;
}

/**
 * A page's scores. Lighthouse now and then loses the trace of a page load (NO_NAVSTART on CI's runners), so a run that
 * fails is tried once more, and only two in a row give null. A performance score under the floor is measured once more
 * too, as a scene that misses on its frame times is (scripts/check.ts), and fails only when it misses both times. The
 * other scores do not hang on the machine's speed: they get no second chance.
 */
export async function scored(run: () => Promise<Record<string, number> | null>): Promise<Record<string, number> | null> {
  const first = await run() ?? (console.log('  Lighthouse did not run, once more'), await run());
  if (!first || first.performance >= LIMITS.performance) return first;
  console.log(`  performance ${first.performance}, floor ${LIMITS.performance}: measured once more`);
  const again = await run();
  return { ...first, performance: Math.max(first.performance, again?.performance ?? 0) };
}

/** Audits `pages` of the site at `base`, one at a time: the scores by page, and what missed the floor. */
export async function audit(base: string, pages: string[], scratch: string): Promise<{ scores: Record<string, Record<string, number>>; failures: string[] }> {
  const all: Record<string, Record<string, number>> = {};
  const failures: string[] = [];
  const fail = (what: string) => { failures.push(what); console.log(`  FAIL ${what}`); };
  for (const page of pages) {
    const url = base + page;
    const slug = page ? page.replace(/\/$/, '').replaceAll('/', '-') : 'sv';
    const out = join(scratch, `lighthouse-${slug}.json`);
    console.log(`\n== Lighthouse ${url}`);
    const scores = await scored(() => measure(url, out));
    if (!scores) { fail(`Lighthouse did not run for ${url}`); continue; }
    for (const [name, score] of Object.entries(scores)) {
      const limit = LIMITS[name as keyof typeof LIMITS];
      if (score < limit) fail(`${url}: Lighthouse ${name} ${score}, floor ${limit}`);
    }
    console.log(`\n== pa11y ${url}`);
    const pa = Bun.spawn(['bunx', 'pa11y', url, '--reporter', 'json'], { cwd: root, env, stdout: 'pipe', stderr: 'inherit' });
    const report = (await new Response(pa.stdout).text()).trim();
    // pa11y exits 2 when it found issues and 1 when it could not test at all (no browser): no report is not a pass.
    if ((await pa.exited) === 1 || !report) { fail(`pa11y did not run for ${url}`); continue; }
    const issues = JSON.parse(report) as Array<{ type: string; message: string; selector: string }>;
    const errors = issues.filter((i) => i.type === 'error');
    scores.pa11yErrors = errors.length;
    for (const e of errors) console.log(`  ${e.selector}: ${e.message}`);
    if (errors.length > LIMITS.pa11yErrors) fail(`${url}: pa11y found ${errors.length} errors`);
    else console.log('  no errors');
    all[page || 'sv'] = scores;
  }
  return { scores: all, failures };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const pages = !args.length ? PAGES : args.length === 2 && args[0] === '--shard' ? shardOf(PAGES, args[1]) : null;
  if (!pages) {
    console.error(`Usage: bun scripts/audits.ts [--shard <1..n>/<n>], with at most ${PAGES.length} shards. Build first (bunx vite build).`);
    process.exit(2);
  }
  const scratch = join(root, 'perf/.run');
  await Bun.write(join(scratch, '.keep'), '');
  const port = freePort();
  const url = `http://localhost:${port}/`;
  const stop = await serve('production server', ['bun', 'scripts/serve.ts'], url, { PORT: String(port) });
  let failures: string[];
  try {
    // The first Chrome of a fresh runner reads itself off a cold disk, which cost the first page 2 to 20 points of
    // performance. That is the machine, not the page, so one load goes unscored first. After the quick gates (`--web`)
    // Chrome has already run.
    console.log(`\n== Warming Chrome up on ${url}${pages[0]}`);
    await lighthouse(url + pages[0], join(scratch, 'lighthouse-warm-up.json'));
    ({ failures } = await audit(url, pages, scratch));
  } finally {
    stop();
  }
  console.log(failures.length ? `\n${failures.length} problem${failures.length > 1 ? 's' : ''}:\n  ${failures.join('\n  ')}` : `\n${pages.length} of ${PAGES.length} pages audited, all at par.`);
  process.exit(failures.length ? 1 : 0);
}
