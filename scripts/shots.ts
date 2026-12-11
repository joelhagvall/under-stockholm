// Pictures of the stations' platforms, to see at a glance that each still looks like itself: `bun run shots` (with
// `bun run dev` running). Headless Chrome on this computer's GPU goes to each station in a held moment (a fixed
// weekday noon, clear weather, no passengers, the trains out of view) and takes two pictures: along the platform, and
// turned toward a track wall. They go to `shots/now/` (ignored by git: pictures never go in the repository), the run
// before moves to `shots/prev/`, and each line gets a contact sheet, `shots/<line>.png`, with the stations that
// changed since the run before framed in red and listed. A change is only a question: most are meant.
//
//   bun run shots                  every station, about a quarter of an hour
//   bun run shots red              one line's stations (blue, red, green)
//   bun run shots Globen,Kista     these stations
//   bun run shots --url http://localhost:5181/
//   bun run shots commuter --sheets  only draw the sheets and galleries again from the pictures already taken
//   bun run shots Gullmarsplan --view -30,0.3,17,1.6,0.05   also a picture from here: from the station's middle along
//                                  and across, feet over the rails, `player.yaw` and pitch (`;` between several views),
//                                  and a sixth number to set the clock to that second of its hour first (a tram in)
//
// The pictures are there to be looked at, by a person or by an agent reading the sheets.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import puppeteer, { type Page } from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './chrome';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('url', 'http://localhost:5180/');
const OUT = 'shots';
const NOW = join(OUT, 'now');
const PREV = join(OUT, 'prev');
/** The mean difference, 0 to 255 per channel, over which a station counts as changed since the run before. */
const CHANGED = 6;
const THUMBS = join(OUT, 'thumbs');
const WIDTH = 1100;
const HEIGHT = 620;
const SHEETS_ONLY = process.argv.includes('--sheets');
const wanted = process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--url' && all[i - 1] !== '--view') ?? '';
/** More viewpoints per station (`--view`): dx, y, dz from its middle, yaw and pitch. */
const VIEWS = arg('view', '').split(';').filter(Boolean).map((v) => v.split(',').map(Number));
if (VIEWS.some((v) => v.length < 5 || v.length > 6 || v.some((n) => !Number.isFinite(n)))) throw new Error('--view takes dx,y,dz,yaw,pitch[,second of the hour] (and ; between views)');

interface Station { index: number; name: string; line: string; lineName: string; routes: string[]; open: boolean }

/** A file name for a station: its line and name, plainly spelled. */
const fileOf = (s: Station, k: 'a' | 'b') => `${s.line}-${s.name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${k}.png`;

/**
 * A line's gallery, `shots/<line>.html`: every station's two pictures, its name, routes and whether it lies in the open,
 * on a page that follows the viewer's theme, for a person to open or an agent to show inline (the images are absolute
 * paths, which a page renderer can inline).
 */
function gallery(stations: Station[]): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const thumb = (s: Station, k: 'a' | 'b') => resolve(THUMBS, fileOf(s, k).replace(/\.png$/, '.jpg'));
  const names = [...new Set(stations.map((s) => s.lineName))].join(', ');
  const cards = stations.map((s) => `<figure><div class="pair"><img src="${thumb(s, 'a')}" alt="${esc(s.name)}, along the platform"><img src="${thumb(s, 'b')}" alt="${esc(s.name)}, toward the track"></div><figcaption><b>${esc(s.name)}</b><span>${s.open ? 'ovan jord' : 'under jord'} · ${s.routes.join(', ')}</span></figcaption></figure>`).join('');
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(names)}</title><style>
h1{font-size:18px;margin:0 0 4px}header p{margin:0 0 12px;color:var(--muted-foreground,#777);font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}
figure{margin:0;background:var(--card,transparent);border:1px solid var(--border,#8884);border-radius:var(--radius,6px);overflow:hidden}
.pair img{width:100%;display:block;aspect-ratio:560/316;object-fit:cover}.pair img+img{display:none}
.pair:hover img:first-child{display:none}.pair:hover img+img{display:block}
figcaption{display:flex;justify-content:space-between;gap:8px;padding:6px 10px;font-size:13px}figcaption span{color:var(--muted-foreground,#777);font-size:12px}
</style></head><body><header><h1>${esc(names)}</h1><p>${stations.length} stationer, längs perrongen (håll pekaren över för vyn mot spåret). ${new Date().toISOString().slice(0, 10)}, vardag kl 12, klart väder.</p></header><div class="grid">${cards}</div></body></html>`;
}

async function start(page: Page): Promise<void> {
  const url = new URL(BASE);
  url.searchParams.set('debug', '');
  url.searchParams.set('clock', '2026-09-23T12:00');
  url.searchParams.set('weather', 'clear');
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url.toString(), { waitUntil: 'load' });
      await new Promise((r) => setTimeout(r, 1500));
      await page.click('#start');
      await page.waitForFunction('window.__us', { timeout: 120_000 });
      break;
    } catch (err) {
      if (attempt >= 3) throw err;
    }
  }
  await new Promise((r) => setTimeout(r, 3000));
  // Only the world: no HUD, map or captions.
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas.game-canvas { visibility: visible !important; }' });
}

/** Takes the two pictures of one station, the trains hidden so each run sees the same platform. */
async function shoot(page: Page, s: Station): Promise<void> {
  await page.evaluate(`__us.goto(${s.index})`);
  await new Promise((r) => setTimeout(r, 2500));
  await page.waitForFunction('!__us.world.building && !__us.world.paused.length', { timeout: 30_000, polling: 250 }).catch(() => {});
  const hideTrains = `(() => { for (const t of [...__us.services.map((v) => v.train), __us.silver?.train].filter(Boolean)) t.group.visible = false; })()`;
  await page.evaluate(`(() => { __us.player.pitch = 0.05; ${hideTrains}; })()`);
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: join(NOW, fileOf(s, 'a')) });
  await page.evaluate(`(() => { __us.player.yaw += 1.2; __us.player.pitch = 0.15; ${hideTrains}; })()`);
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: join(NOW, fileOf(s, 'b')) });
  for (const [k, [dx, y, dz, yaw, pitch, second]] of VIEWS.entries()) {
    if (second !== undefined) await page.evaluate(`__us.time = Math.floor(__us.time / 3600) * 3600 + ${second}`);
    const put = `(() => { const s = __us.world.stations[${s.index}]; __us.player.teleport(__us.player.feet.clone().set(s.cx + ${dx}, ${y}, ${dz}), ${yaw}); __us.player.pitch = ${pitch}; ${hideTrains}; })()`;
    await page.evaluate(put);
    await new Promise((r) => setTimeout(r, 1500));
    // Again just before the picture, two frames on: where nothing can be stood on (beyond the fences), it falls.
    await page.evaluate(put);
    await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const path = join(NOW, fileOf(s, 'a').replace(/-a\.png$/, `-v${k + 1}.png`));
    await page.screenshot({ path });
    console.log(path);
  }
}

// The run before becomes the one to compare with; a run of a few stations keeps the rest of the last one.
mkdirSync(OUT, { recursive: true });
if (existsSync(NOW) && !SHEETS_ONLY) {
  rmSync(PREV, { recursive: true, force: true });
  renameSync(NOW, PREV);
}
mkdirSync(NOW, { recursive: true });
mkdirSync(THUMBS, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: WIDTH, height: HEIGHT });
  // Passengers off, as a new visitor has them: they stand somewhere else every run.
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('under-stockholm:passengers', 'off'); } catch { /* No storage. */ } });
  await start(page);
  const all = (await page.evaluate(`__us.world.net.stations.map((s, index) => {
    const line = __us.world.net.lines[s.line];
    return { index, name: s.name, line: line.id, lineName: line.name, routes: s.branch ? [].concat(s.branch) : line.routes.map((r) => r.number), open: !!s.open };
  })`)) as Station[];
  const names = wanted.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  const stations = all.filter((s) => s.name !== 'Kymlinge' && (!names.length || names.includes(s.line) || names.includes(s.name.toLowerCase())));
  if (!stations.length) throw new Error(`No station or line called ${wanted}`);
  console.log(`${stations.length} stations`);
  for (const [k, s] of SHEETS_ONLY ? [] : stations.entries()) {
    // Another session's edit may reload the page under us: start again and take the station again.
    for (let tries = 0; ; tries++) {
      try {
        if (!(await page.evaluate('!!window.__us'))) await start(page);
        await shoot(page, s);
        break;
      } catch (err) {
        if (tries >= 2) { console.error(`${s.name}: ${err}`); break; }
        await start(page).catch(() => {});
      }
    }
    if ((k + 1) % 10 === 0) console.log(`  ${k + 1} of ${stations.length}`);
  }
  // A station left out of this run keeps its pictures from the last.
  if (existsSync(PREV) && !SHEETS_ONLY) for (const f of readdirSync(PREV)) if (!existsSync(join(NOW, f))) writeFileSync(join(NOW, f), readFileSync(join(PREV, f)));

  // The contact sheets, drawn in the page: each station's first picture, its name, and a red frame where it changed.
  const changes: Array<[string, number]> = [];
  for (const line of [...new Set(stations.map((s) => s.line))]) {
    const own = all.filter((s) => s.line === line && s.name !== 'Kymlinge' && existsSync(join(NOW, fileOf(s, 'a'))));
    const data = (dir: string, f: string) => (existsSync(join(dir, f)) ? `data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}` : null);
    const sheet = await browser.newPage();
    // Drawn a station at a time: every picture of a long line at once, with the run before's, is more than one
    // message to the page can carry.
    await sheet.evaluate((count: number) => {
      const W = 440, H = 248, COLS = 4;
      const c = document.createElement('canvas');
      c.width = W * COLS;
      c.height = H * Math.ceil(count / COLS);
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      (window as unknown as { __sheet: HTMLCanvasElement }).__sheet = c;
    }, own.length);
    const changed: Array<[string, number]> = [];
    for (const [k, s] of own.entries()) {
      const t = { name: s.name, now: data(NOW, fileOf(s, 'a'))!, prev: data(PREV, fileOf(s, 'a')), prevB: data(PREV, fileOf(s, 'b')), nowB: data(NOW, fileOf(s, 'b')) };
      const d = (await sheet.evaluate(async (t, k: number, CHANGED: number) => {
        const load = (src: string) => new Promise<HTMLImageElement>((done) => { const i = new Image(); i.onload = () => done(i); i.src = src; });
        /** The mean difference per channel between two pictures, compared small. */
        const differ = async (a: string, b: string | null) => {
          if (!b) return 0;
          const [x, y] = await Promise.all([load(a), load(b)]);
          const c = document.createElement('canvas');
          c.width = 110; c.height = 62;
          const g = c.getContext('2d')!;
          g.drawImage(x, 0, 0, 110, 62);
          const p = g.getImageData(0, 0, 110, 62).data;
          g.drawImage(y, 0, 0, 110, 62);
          const q = g.getImageData(0, 0, 110, 62).data;
          let sum = 0;
          for (let i = 0; i < p.length; i += 4) sum += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
          return sum / (p.length / 4) / 3;
        };
        const W = 440, H = 248, COLS = 4;
        const g = (window as unknown as { __sheet: HTMLCanvasElement }).__sheet.getContext('2d')!;
        const x = (k % COLS) * W;
        const y = Math.floor(k / COLS) * H;
        g.drawImage(await load(t.now), x, y, W, H);
        const d = Math.max(await differ(t.now, t.prev), t.nowB ? await differ(t.nowB, t.prevB) : 0);
        g.font = '600 18px system-ui, sans-serif';
        g.fillStyle = '#000';
        g.fillRect(x, y, g.measureText(t.name).width + 14, 26);
        g.fillStyle = '#ffd400';
        g.fillText(t.name, x + 7, y + 19);
        if (d > CHANGED) {
          g.strokeStyle = '#e0201a';
          g.lineWidth = 6;
          g.strokeRect(x + 3, y + 3, W - 6, H - 6);
        }
        // Small copies for the gallery, light enough to show a whole line at once.
        const thumb = async (src: string | null) => {
          if (!src) return null;
          const c = document.createElement('canvas');
          c.width = 560; c.height = 316;
          c.getContext('2d')!.drawImage(await load(src), 0, 0, 560, 316);
          return c.toDataURL('image/jpeg', 0.72);
        };
        return { d, a: await thumb(t.now), b: await thumb(t.nowB) };
      }, t, k, CHANGED)) as { d: number; a: string | null; b: string | null };
      for (const [k, url] of [['a', d.a], ['b', d.b]] as const) if (url) writeFileSync(join(THUMBS, fileOf(s, k).replace(/\.png$/, '.jpg')), Buffer.from(url.split(',')[1], 'base64'));
      if (d.d > CHANGED) changed.push([s.name, Math.round(d.d)]);
    }
    const result = { png: (await sheet.evaluate(() => (window as unknown as { __sheet: HTMLCanvasElement }).__sheet.toDataURL('image/png'))) as string, changed };
    await sheet.close();
    writeFileSync(join(OUT, `${line}.png`), Buffer.from(result.png.split(',')[1], 'base64'));
    changes.push(...result.changed);
    writeFileSync(join(OUT, `${line}.html`), gallery(own));
    console.log(`${join(OUT, `${line}.png`)} and ${line}.html: ${own.length} stations`);
  }
  if (!existsSync(PREV)) console.log('\nThe first run: nothing to compare with yet.');
  else if (changes.length) console.log(`\nChanged since the run before (mean difference, ${CHANGED} and over): ${changes.map(([n, d]) => `${n} ${d}`).join(', ')}`);
  else console.log('\nNothing changed since the run before.');
} finally {
  await browser.close();
}
