// The only way the site goes live: `bun run deploy` (to https://understockholm.com/, or SITE_URL if set). It deploys
// exactly what is on GitHub's main, and only after the quality gate has passed on it:
//   1. the working tree must be clean and HEAD pushed (on origin/main), so what is built is what was checked;
//   2. the address (SITE_URL, by default the game's own domain): the canonical, hreflang and preview links need it;
//   3. `bun scripts/check.ts`, all of it (skipped when the last run already passed it on exactly this tree, build and
//      baseline, as after `bun run release`);
//   4. the production build with SITE_URL, its size budgets again, and a check that no unapproved audio or maps ship;
//   5. the upload with `bunx wrangler deploy` (wrangler.jsonc), keeping source maps locally in `.maps/`.
// Options:
//   --dry-run   everything but the upload.

import { readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { keepMaps } from './sourcemaps';
import { baselineHash, buildShape, tested } from './tested';

const root = join(import.meta.dir, '..');
const dist = join(root, 'dist');
const DRY = process.argv.includes('--dry-run');

async function sh(cmd: string[], env: Record<string, string> = {}, quiet = false): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(cmd, { cwd: root, env: { ...process.env, ...env }, stdout: quiet ? 'pipe' : 'inherit', stderr: quiet ? 'pipe' : 'inherit' });
  const out = quiet ? (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text()) : '';
  return { code: await proc.exited, out: out.trim() };
}

function stop(message: string): never {
  console.error(`\nNot deployed: ${message}`);
  process.exit(1);
}

/** Stops unless the tree is clean and HEAD is `commit` (when given): nothing may change between the gate and the upload. */
async function clean(commit?: string): Promise<string> {
  const dirty = (await sh(['git', 'status', '--porcelain'], {}, true)).out;
  if (dirty) stop(`the working tree has changes (commit or stash them first):\n${dirty}`);
  const head = (await sh(['git', 'rev-parse', '--short', 'HEAD'], {}, true)).out;
  if (commit && head !== commit) stop(`HEAD moved from ${commit} to ${head} during the deploy.`);
  return head;
}

// 1. What is deployed is what is committed and pushed.
const commit = await clean();
if ((await sh(['git', 'fetch', '--quiet', 'origin', 'main'], {}, true)).code !== 0) stop('could not reach origin to check that HEAD is pushed.');
if ((await sh(['git', 'merge-base', '--is-ancestor', 'HEAD', 'origin/main'], {}, true)).code !== 0) stop('HEAD is not on origin/main. Push it first (the pre-push gate runs), then deploy.');

// 2. The real address: the game's domain (wrangler.jsonc's routes), unless SITE_URL says otherwise.
const SITE_URL = (process.env.SITE_URL ?? 'https://understockholm.com/').replace(/\/?$/, '/');
if (!/^https:\/\/[^/]+\/$/.test(SITE_URL)) stop('SITE_URL must be the site\'s https address, for example SITE_URL=https://understockholm.com/ bun run deploy.');
const buildEnv: Record<string, string> = { SITE_URL };

// 3. The gate.
console.log(`\n==== Deploying ${commit} to ${SITE_URL}${DRY ? ' (dry run)' : ''}: the gate first`);
if (await tested('release', ['HEAD'], { shape: buildShape(), baseline: baselineHash() })) {
  console.log('The gate already passed on exactly this tree and build (perf/last-run.json): not run again.');
} else if ((await sh(['bun', 'scripts/check.ts'])).code !== 0) {
  stop('the quality gate failed (see above). Fix it, or accept a change that is meant to cost with `bun run check --perf --accept` and commit the baseline.');
}

// 4. The build that goes out, with the real address, from the same commit.
await clean(commit);
console.log('\n==== Production build');
if ((await sh(['bunx', 'vite', 'build'], buildEnv)).code !== 0 || (await sh(['bun', 'scripts/check-budgets.ts'])).code !== 0) stop('the production build failed.');
rmSync(join(dist, '.vite'), { recursive: true, force: true });
const files = (function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === '.DS_Store') { rmSync(path); return []; }
    return statSync(path).isDirectory() ? walk(path) : [relative(dist, path)];
  });
})(dist);
const maps = files.filter((f) => f.endsWith('.map'));
if (maps.length) stop(`a source map would be uploaded: ${maps.slice(0, 5).join(', ')}`);
// Of the audio, only the free recordings of people (audio/sfx/*.mp3 etc., never docs) may ever go out.
const clips = files.filter((f) => f.startsWith('audio/') && (!f.startsWith('audio/sfx/') || !/\.(?:mp3|ogg|wav|m4a)$/i.test(f)));
if (clips.length) stop(`unapproved audio would be uploaded: ${clips.slice(0, 5).join(', ')}...`);
console.log(`${files.length} files to upload, none of them a recorded announcement.`);

// 5. The upload.
if (DRY) {
  console.log(`\nDry run: ${commit} passed the gate and dist/ is built for ${SITE_URL}. Nothing was uploaded.`);
  process.exit(0);
}
await clean(commit);
console.log('\n==== Upload');
if ((await sh(['bunx', 'wrangler', 'deploy'])).code !== 0) stop('wrangler could not upload it.');
const kept = keepMaps();
console.log(`\nLive: ${commit} at ${SITE_URL}. ${kept} source maps kept in .maps/.`);
