// Pictures of one stock's train at a station, today and in the time machine, to set beside photographs of the real
// thing: `bun run train-shots` (with `bun run dev` running). Headless Chrome on this computer's GPU stands by a train
// of the stock waiting at the platform (`__us.trainView`) and takes each view. The pictures go to `shots/trains/`
// (ignored by git), named `<stock>-<era>-<view>.png`; errors in the page are printed and fail the run.
//
//   bun run train-shots                                   the X1 at Solna in 1975: front, side, rear, cab
//   bun run train-shots --stock x1 --views coupling,aisle --passengers on
//   bun run train-shots --stock x60 --era now
//   bun run train-shots --stock c30 --station Slussen --era 1975,now --views front,rear
//   bun run train-shots --url http://localhost:5181/

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './chrome';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('url', 'http://localhost:5180/');
const STOCK = arg('stock', 'x1');
const STATION = arg('station', 'Solna');
const ERAS = arg('era', '1975').split(',');
const VIEWS = arg('views', 'front,side,rear,cab').split(',');
const PASSENGERS = arg('passengers', 'off');
const OUT = join('shots', 'trains');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--window-size=1100,620'] });
const errors: string[] = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 620 });
  // Boots in the first era asked for, as a visitor who left it there would.
  await page.evaluateOnNewDocument((era: string, passengers: string) => {
    localStorage.setItem('under-stockholm:era', era);
    localStorage.setItem('under-stockholm:passengers', passengers);
  }, ERAS[0], PASSENGERS);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const url = new URL(BASE);
  url.searchParams.set('debug', '');
  url.searchParams.set('clock', '2026-09-23T12:00');
  url.searchParams.set('weather', 'clear');
  await page.goto(url.toString(), { waitUntil: 'load' });
  await sleep(1500);
  await page.click('#start');
  await page.waitForFunction('window.__us', { timeout: 120_000 });
  await sleep(3000);
  // Only the world: no HUD, map or captions.
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas.game-canvas { visibility: visible !important; }' });
  const index = await page.evaluate(`__us.world.stations.findIndex((s) => s.name === ${JSON.stringify(STATION)})`);
  if (index === -1) throw new Error(`No station ${STATION}`);
  await page.evaluate(`__us.goto(${index})`);
  await sleep(2500);
  await page.waitForFunction('!__us.world.building && !__us.world.paused.length', { timeout: 30_000, polling: 250 }).catch(() => {});
  for (const era of ERAS) {
    await page.evaluate(`__us.era.set(${JSON.stringify(era)})`);
    await sleep(500);
    for (const view of VIEWS) {
      const service = await page.evaluate(`__us.trainView(${JSON.stringify(STOCK)}, ${JSON.stringify(view)})`);
      if (service === null) { errors.push(`no ${STOCK} train stopped at ${STATION} in ${era}`); continue; }
      await sleep(1200);
      const file = join(OUT, `${STOCK}-${era}-${view}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
  }
} finally {
  await browser.close();
}
if (errors.length) {
  console.error(errors.slice(0, 10).join('\n'));
  process.exit(1);
}
