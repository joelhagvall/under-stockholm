// The Worker, the hub and the feeds' object together, as Cloudflare runs them: `bun scripts/worker-check.ts`, part of
// `bun run check`'s quick gates (after the build, which the Worker's static assets need). It starts `wrangler dev` with
// each address's share of the day and the three budgets set small, and walks what docs/DRIFT.md section 3 promises: an
// address past its share is refused by the hub, which says so, and then by the Worker alone; sockets and their messages
// count; an IPv6 /48 is one block; and the players' budget, the notes' and reports' and the feeds' cannot spend each other.
// Every scenario uses addresses of its own, as the counts are kept per address for the whole run.
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const root = join(import.meta.dir, '..');
const probe = Bun.serve({ port: 0, fetch: () => new Response() });
const port = probe.port!;
probe.stop(true);
const base = `http://localhost:${port}`;
const state = mkdtempSync(join(tmpdir(), 'worker-check-'));
const vars = { ADDRESS_DAY: 3, BLOCK_DAY: 4, GHOST_BUDGET: 40, DATA_BUDGET: 60, FEED_BUDGET: 3 };
const wrangler = Bun.spawn(
  ['bunx', 'wrangler', 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state, '--show-interactive-dev-session=false', '--log-level', 'warn',
    ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
  // Its log (sockets the checks close while the hub still talks, the budget lines) is shown only if something failed.
  { cwd: root, stdout: 'ignore', stderr: 'pipe' },
);
const log = new Response(wrangler.stderr).text();

const failures: string[] = [];
function expect(what: string, actual: unknown, wanted: unknown): void {
  const ok = actual === wanted;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: got ${String(actual)}, wanted ${String(wanted)}`}`);
  if (!ok) failures.push(what);
}

/** A GET from `ip`: its status and whether the hub (rather than the Worker) said the address is spent, and whose. */
async function get(path: string, ip: string): Promise<{ status: number; scope: string | null }> {
  const r = await fetch(`${base}${path}`, { headers: { 'cf-connecting-ip': ip, accept: 'application/json' } });
  await r.arrayBuffer();
  return { status: r.status, scope: r.headers.get('x-spent-scope') };
}

/** A socket from `ip`: 'hello' when it was let in, else the code it was closed with. Sends `messages` poses first. */
function socket(ip: string, messages = 0): Promise<string> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${port}/ghosts`, { headers: { 'cf-connecting-ip': ip } } as unknown as string[]);
    let hello = false;
    ws.onmessage = async (event) => {
      if (!String(event.data).includes('hello')) return;
      hello = true;
      if (!messages) { ws.close(); return; }
      // Within the per-socket rate (server/pose.ts), so only the day's share can close it.
      for (let i = 0; i < messages; i++) {
        if (ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ t: 'p', p: [1, 1, 1, 0, -1, 0, 0] }));
        if (i % 8 === 7) await Bun.sleep(550);
      }
      setTimeout(() => ws.close(), 1500);
    };
    ws.onclose = (event) => resolve(event.code === 4000 ? '4000' : hello ? 'hello' : String(event.code));
    ws.onerror = () => {};
  });
}

try {
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    try { up = (await fetch(`${base}/notes`, { headers: { 'cf-connecting-ip': '192.0.2.250' } })).ok; } catch { await Bun.sleep(250); }
  }
  if (!up) throw new Error('wrangler dev did not come up');

  console.log('browser security headers');
  const distHeaders = await Bun.file(join(root, 'dist', '_headers')).text();
  const headerRuleCount = distHeaders.trim().split(/\n\n+/).length;
  expect('_headers stays within Cloudflare\'s 100-rule limit', headerRuleCount <= 100, true);
  expect('_headers blocks indexing on *.workers.dev', distHeaders.includes('https://*.workers.dev/*\n  X-Robots-Tag: noindex, nofollow'), true);
  for (const path of ['/', '/en/', '/perf', '/errors', '/feeds/not-a-feed']) {
    const r = await fetch(`${base}${path}`, { headers: { accept: 'text/html', 'cf-connecting-ip': '192.0.2.251' } });
    expect(`${path} refuses embedding`, r.headers.get('x-frame-options'), 'DENY');
    expect(`${path} prevents MIME sniffing`, r.headers.get('x-content-type-options'), 'nosniff');
    const csp = r.headers.get('content-security-policy') ?? '';
    expect(`${path} blocks inline scripts`, /script-src[^;]*'unsafe-inline'/.test(csp), false);
    expect(`${path} blocks eval / unsafe-eval`, csp.includes("'unsafe-eval'") || csp.includes("'wasm-unsafe-eval'"), false);
    expect(`${path} sets robots indexing policy`, r.headers.get('x-robots-tag'), path === '/' || path === '/en/' ? null : 'noindex, nofollow');
    await r.arrayBuffer();
  }
  console.log('static asset cache headers');
  for (const [path, wanted] of [
    ['/audio/sfx/klirr.mp3', 'public, max-age=604800'],
    ['/icon-192.png', 'public, max-age=604800'],
    ['/favicon.svg', 'public, max-age=86400'],
    ['/manifest.webmanifest', 'public, max-age=86400'],
    ['/og-sv.jpg', 'public, max-age=86400'],
    ['/sitemap.xml', 'public, max-age=3600'],
    ['/tvarbanan/index.md', 'public, max-age=3600'],
  ] as const) {
    const r = await fetch(`${base}${path}`, { headers: { 'cf-connecting-ip': '192.0.2.251' } });
    expect(`${path} returns 200`, r.status, 200);
    expect(`${path} sets Cache-Control`, r.headers.get('cache-control'), wanted);
    await r.arrayBuffer();
  }
  const sfxReadme = await fetch(`${base}/audio/sfx/README.md`, { headers: { 'cf-connecting-ip': '192.0.2.251' } });
  expect('/audio/sfx/README.md is stripped from dist', sfxReadme.status, 404);
  await sfxReadme.arrayBuffer();
  const tvarbanan = await fetch(`${base}/tvarbanan/`, { headers: { accept: 'text/html', 'cf-connecting-ip': '192.0.2.251' } });
  expect('/tvarbanan/ advertises llms.txt via Link header', tvarbanan.headers.get('link')?.includes('llms.txt'), true);
  await tvarbanan.arrayBuffer();
  console.log('agent negotiation and markdown 404');
  for (const path of ['/', '/en/', '/om/', '/en/about/', '/integritet/', '/en/privacy/']) {
    const htmlR = await fetch(`${base}${path}`, { headers: { accept: 'text/html', 'cf-connecting-ip': '192.0.2.251' } });
    expect(`${path} HTML sets Vary: Accept`, htmlR.headers.get('vary')?.includes('Accept'), true);
    await htmlR.arrayBuffer();
    const mdR = await fetch(`${base}${path}`, { headers: { accept: 'text/markdown', 'cf-connecting-ip': '192.0.2.251' } });
    expect(`${path} Accept: text/markdown returns 200`, mdR.status, 200);
    expect(`${path} Accept: text/markdown sets text/markdown`, mdR.headers.get('content-type')?.startsWith('text/markdown'), true);
    expect(`${path} Accept: text/markdown sets Vary: Accept`, mdR.headers.get('vary')?.includes('Accept'), true);
    const mdBody = await mdR.text();
    expect(`${path} Markdown starts with H1`, mdBody.startsWith('# '), true);
  }
  const missingR = await fetch(`${base}/nonexistent-agentic-probe`, { headers: { 'cf-connecting-ip': '192.0.2.251' } });
  expect('unknown path returns 404', missingR.status, 404);
  expect('unknown path returns Markdown content-type', missingR.headers.get('content-type')?.startsWith('text/markdown'), true);
  const missingBody = await missingR.text();
  expect('unknown path 404 points at llms.txt', missingBody.includes('/llms.txt'), true);
  const aboutRedir = await fetch(`${base}/about`, { redirect: 'manual', headers: { 'cf-connecting-ip': '192.0.2.251' } });
  expect('/about redirects to /en/about/', aboutRedir.status, 301);
  expect('/about Location is /en/about/', aboutRedir.headers.get('location'), '/en/about/');
  await aboutRedir.arrayBuffer();
  // Every non-HTML file in dist/ must match a Cache-Control rule in _headers, and no stray docs/maps may ship.
  const cachePatterns = distHeaders
    .split(/\n(?=\S)/)
    .map((block) => block.trim().split('\n'))
    .filter((lines) => lines.some((line) => /^\s+cache-control:/i.test(line)))
    .map(([pattern]) => pattern.trim())
    .filter((pattern) => !pattern.startsWith('http://') && !pattern.startsWith('https://'))
    .map((pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`));
  const distDir = join(root, 'dist');
  const distFiles = (function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [relative(distDir, full)];
    });
  })(distDir);
  const strayDist = distFiles.filter((f) => /(?:^|\/)(?:\.DS_Store|README\.md)$|\.map$/i.test(f));
  expect('dist/ contains no stray README, .DS_Store, or .map files', strayDist.join(', '), '');
  const uncachedDist = distFiles.filter((f) => f !== '_headers' && f !== '_redirects' && !f.startsWith('.vite/') && !f.endsWith('.html') && !cachePatterns.some((re) => re.test(`/${f}`)));
  expect('every non-HTML file in dist/ matches a Cache-Control rule in _headers', uncachedDist.join(', '), '');

  console.log('an address past its share');
  for (let i = 1; i <= 3; i++) expect(`request ${i} is let through`, (await get('/notes', '203.0.113.1')).status, 200);
  const fourth = await get('/notes', '203.0.113.1');
  expect('the next is refused', fourth.status, 429);
  expect('...by the hub, which names the address', fourth.scope, 'address');
  const fifth = await get('/notes', '203.0.113.1');
  expect('and after that refused', fifth.status, 429);
  expect('...by the Worker alone', fifth.scope, null);
  expect('another address is let through', (await get('/notes', '203.0.113.2')).status, 200);
  expect('feeds count too', (await get('/feeds/weather', '203.0.113.1')).status, 429);

  console.log('sockets');
  for (let i = 1; i <= 3; i++) expect(`socket ${i} is let in`, await socket('203.0.113.3'), 'hello');
  expect('the next is closed as spent, by the hub', await socket('203.0.113.3'), '4000');
  expect('and the one after, by the Worker', await socket('203.0.113.3'), '4000');
  // One request for the socket, then one per twenty messages: past a share of three after 60.
  expect('messages count against the address', await socket('203.0.113.4', 80), '4000');
  expect('a socket that sends little stays', await socket('203.0.113.5', 30), 'hello');

  console.log('other sites');
  const foreign = { 'cf-connecting-ip': '203.0.113.6', origin: 'https://evil.example' };
  const refused = await fetch(`${base}/notes`, { method: 'POST', headers: foreign, body: '{}' });
  expect('a note posted from another site is refused', refused.status, 403);
  expect('a refused request still has security headers', refused.headers.get('x-frame-options'), 'DENY');
  const opens = (origin: string) => new Promise<boolean>((resolve) => {
    const ws = new WebSocket(`ws://localhost:${port}/ghosts`, { headers: { 'cf-connecting-ip': '203.0.113.6', origin } } as unknown as string[]);
    ws.onopen = () => { ws.close(); resolve(true); };
    ws.onerror = () => resolve(false);
  });
  expect('a socket from another site is refused', await opens('https://evil.example'), false);
  expect('...while one from the game\'s own page is let in', await opens(base), true);

  console.log('an IPv6 /48 is one block');
  for (const [i, ip] of ['2001:db8:9:1::1', '2001:db8:9:1::2', '2001:db8:9:2::1', '2001:db8:9:2::2'].entries()) expect(`request ${i + 1} from the block is let through`, (await get('/notes', ip)).status, 200);
  const fromBlock = await get('/notes', '2001:db8:9:3::1');
  expect('a new /64 in the spent block is refused', fromBlock.status, 429);
  expect('...by the hub, which names the block', fromBlock.scope, 'block');
  const again = await get('/notes', '2001:db8:9:4::1');
  expect('and another /64 of it by the Worker', again.status === 429 && again.scope === null, true);
  expect('another block is let through', (await get('/notes', '2001:db8:a:1::1')).status, 200);

  console.log('the feeds\' own budget');
  // SL without the Trafiklab keys is unavailable, and the data center's cache keeps that while the source is paused,
  // so the second ask never reaches the object. Then two feeds that are misses in the cache: the first reaches the
  // object (an answer, or 502 if the source is down), the second is past FEED_BUDGET.
  expect('SL without keys is unavailable', (await get('/feeds/sl', '198.18.3.6')).status, 502);
  expect('...and kept so in the data center\'s cache', (await get('/feeds/sl', '198.18.3.7')).status, 502);
  expect('a feed is answered', (await get('/feeds/weather', '198.18.3.1')).status !== 503, true);
  expect('feeds stop once their budget is spent', (await get('/feeds/warnings', '198.18.3.3')).status, 503);
  expect('...while notes go on', (await get('/notes', '198.18.3.4')).status, 200);
  const spentFeeds = await (await fetch(`${base}/perf`, { headers: { accept: 'application/json', 'cf-connecting-ip': '198.18.3.5' } })).json() as { feedBudget?: { used: number; limit: number } };
  expect('/perf shows the feeds\' budget from their object', `${spentFeeds.feedBudget?.used} of ${spentFeeds.feedBudget?.limit}`, '3 of 3');

  console.log('the players\' and the notes\' budgets');
  let spent = '';
  for (let i = 0; i < 60 && spent !== '4000'; i++) spent = await socket(`198.51.100.${i + 1}`);
  expect('other players stop once their budget is spent', spent, '4000');
  expect('...while notes go on', (await get('/notes', '198.18.0.1')).status, 200);
  let status = 200;
  for (let i = 0; i < 80 && status === 200; i++) status = (await get('/notes', `198.18.1.${i + 1}`)).status;
  expect('notes stop once the notes\' and reports\' budget is spent', status, 503);
  const perf = await (await fetch(`${base}/perf`, { headers: { accept: 'application/json', 'cf-connecting-ip': '198.18.2.1' } })).json().catch(() => null);
  // Past its budget /perf answers 503 too; the page itself is checked in tests/perf.test.ts.
  expect('/perf is spent with the rest', perf, null);
} catch (error) {
  failures.push(String(error));
  console.log(`  FAIL ${String(error)}`);
} finally {
  wrangler.kill();
  await wrangler.exited;
  rmSync(state, { recursive: true, force: true });
}

if (failures.length) {
  console.log(`\nwrangler dev said:\n${await log}`);
  console.log(`\n${failures.length} of the Worker's promises broken.`);
  process.exit(1);
}
console.log('\nThe Worker, the hub and the feeds keep every limit.');
