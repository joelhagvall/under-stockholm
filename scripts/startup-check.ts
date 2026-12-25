// The built landing page's recovery for lazy game chunks: one bad asset response must reload and reopen the game,
// while an asset that stays missing must return to the menu without a reload loop. Keep the built page's prefetch
// enabled: also check failures before the click, including a cached HTML response.
// Local files only, with ?debug so no player reports are sent. Run after a build, or through `bun run check`.
import { join } from 'node:path';
import puppeteer, { type Browser } from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './chrome';

const dist = join(import.meta.dir, '..', 'dist');
const manifest = await Bun.file(join(dist, '.vite/manifest.json')).json();
const bootChunk: string | undefined = manifest['src/game/boot.ts']?.file;
if (!bootChunk) {
  console.log('No game boot chunk in manifest: skipping startup recovery.');
  process.exit(0);
}
const bootPath = `/${bootChunk}`;

/**
 * `requests` is how often the page asks for the boot chunk in all, where the cache settles that. After a direct click it does
 * not: the preload and the import share a request or not by how fast the answer comes, and the page fetches the game ahead
 * two seconds after loading if the click is later than that. There each load must ask by script, once or twice.
 */
interface Case { name: string; read: boolean; fault: boolean; missing: boolean; cached: boolean; navigations: number; requests?: number; mime?: string; status?: number }
const cases: Case[] = [
  { name: 'a direct click recovers from a stale build after reload', read: false, fault: true, missing: false, cached: false, navigations: 2 },
  { name: 'a direct click returns to the menu when boot stays missing', read: false, fault: true, missing: true, cached: false, navigations: 2 },
  { name: 'prefetched boot chunk is reused by the game without another download', read: true, fault: false, missing: false, cached: false, navigations: 1, requests: 1 },
  { name: 'a failed prefetch does not prevent the next click from starting', read: true, fault: true, missing: false, cached: false, navigations: 1, requests: 2 },
  { name: 'cached HTML from prefetch is replaced before the game imports it', read: true, fault: true, missing: false, cached: true, navigations: 1, requests: 2 },
  { name: 'a cached missing-file response is replaced before the game imports it', read: true, fault: true, missing: false, cached: true, navigations: 1, requests: 2, status: 404 },
  { name: 'persistent cached HTML from prefetch stops after one reload', read: true, fault: true, missing: true, cached: true, navigations: 2, requests: 2 },
];
/** How many cases run at once. Each has a server and a browser of its own, so no case sees another's requests or cache. */
const LANES = 3;

/** The built page with this case's fault in the boot chunk. Counts what the page asks for. */
function serveCase(test: Case) {
  const seen = { docs: 0, chunks: 0, scripts: [] as number[] };
  let broken = test.fault;
  const clearOnReload = !test.read;
  const server = Bun.serve({
    port: 0, hostname: '127.0.0.1',
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === '/') {
        seen.docs++;
        seen.scripts.push(0);
        if (clearOnReload && seen.docs > 1 && !test.missing) broken = false;
      }
      if (path === bootPath) {
        seen.chunks++;
        if (req.headers.get('sec-fetch-dest') === 'script') seen.scripts[seen.docs - 1]++;
        if (broken) {
          if (!clearOnReload) broken = test.missing;
          return new Response('<!DOCTYPE html><html>missing asset</html>', {
            status: test.status ?? (test.cached ? 200 : 404),
            headers: { 'content-type': test.mime ?? 'text/html', 'cache-control': test.cached ? 'public, max-age=31536000, immutable' : 'no-store' },
          });
        }
      }
      const file = Bun.file(join(dist, path === '/' ? 'index.html' : path));
      if (!await file.exists()) return new Response('Not found', { status: 404 });
      return new Response(file, { headers: { 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store' } });
    },
  });
  return { server, seen };
}

async function check(test: Case, browser: Browser): Promise<void> {
  const { server, seen } = serveCase(test);
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setViewport({ width: 960, height: 600 });
    let navigations = 0;
    const errors: string[] = [];
    page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations++; });
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.goto(`http://127.0.0.1:${server.port}/?debug&clock=2026-09-23T08:05`, { waitUntil: 'load' });
    if (test.read) {
      const response = await page.waitForResponse((r) => new URL(r.url()).pathname === bootPath, { timeout: 30_000 });
      await response.buffer();
      await page.waitForNetworkIdle({ idleTime: 200, timeout: 30_000 });
      if (seen.chunks !== 1 || navigations !== 1 || !await page.evaluate(() => {
        const start = document.querySelector<HTMLButtonElement>('#start');
        return start && !start.disabled && !document.querySelector('#status')?.textContent && !document.querySelector('.game-canvas');
      })) throw new Error(`${test.name}: prefetch must leave the landing page ready for a click`);
    }
    await page.click('#start');
    if (test.missing) {
      await page.waitForFunction(() => {
        const start = document.querySelector<HTMLButtonElement>('#start');
        return start && !start.disabled && !!document.querySelector('#status')?.textContent;
      }, { timeout: 60_000 });
    } else {
      await page.waitForFunction('window.__us || (!document.querySelector("#start").disabled && document.querySelector("#status").textContent)', { timeout: 60_000 });
      if (!await page.evaluate('!!window.__us')) throw new Error(`${test.name}: returned to the menu instead of recovering (${navigations} navigations, ${seen.chunks} boot requests)`);
    }
    const asked = test.requests === undefined
      ? seen.scripts.length === test.navigations && seen.scripts.every((n) => n === 1 || n === 2)
      : seen.chunks === test.requests;
    if (navigations !== test.navigations || !asked || errors.length) throw new Error(`${test.name}: expected ${test.navigations} navigations and ${test.requests ?? 'one or two script'} boot requests${test.requests === undefined ? ' in each' : ''}, got ${navigations} navigations, ${seen.chunks} requests (by script in each load: ${seen.scripts.join(', ')}) and ${errors.length} unhandled errors: ${errors.join('; ')}`);
    console.log(`  ok   ${test.name}`);
  } finally {
    await context.close();
    server.stop(true);
  }
}

const queue = [...cases];
const failures: string[] = [];
async function lane(): Promise<void> {
  // A browser per lane: a page in the background of a shared one may be throttled.
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS] });
  try {
    for (let test = queue.shift(); test; test = queue.shift()) {
      try {
        await check(test, browser);
      } catch (error) {
        const what = String(error);
        failures.push(what.includes(test.name) ? what : `${test.name}: ${what}`);
        console.log(`  FAIL ${failures.at(-1)}`);
      }
    }
  } finally {
    await browser.close();
  }
}
await Promise.all(Array.from({ length: LANES }, lane));
if (failures.length) {
  console.log(`\n${failures.length} of ${cases.length} startup cases failed.`);
  process.exit(1);
}
