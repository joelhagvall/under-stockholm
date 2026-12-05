import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Glob } from 'bun';
import { deployFlags } from '../scripts/tested';

const ROOT = resolve(import.meta.dir, '..');

function trackedFiles(): string[] {
  const out = Bun.spawnSync(['git', 'ls-files'], { cwd: ROOT, stdout: 'pipe' }).stdout.toString();
  return out.split('\n').filter(Boolean);
}

/** Strips JSONC comments while preserving strings (including URLs like https://). */
function parseJsonc(text: string): Record<string, unknown> {
  const stripped = text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('"') ? m : ''));
  return JSON.parse(stripped) as Record<string, unknown>;
}

/** Extracts static ES import specifiers (not dynamic `import()`). */
function staticImports(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/^\s*import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
    out.push(m[1]);
  }
  return out;
}

test('CLAUDE.md only delegates to AGENTS.md and root instructions stay concise', () => {
  const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8').trim();
  expect(claude, 'Put agent rules in AGENTS.md; CLAUDE.md must stay @AGENTS.md').toBe('@AGENTS.md');
  const agentsBytes = readFileSync(join(ROOT, 'AGENTS.md')).byteLength;
  expect(agentsBytes, 'AGENTS.md prose ratchet: encode rules in tests/types/hooks instead of growing root prose').toBeLessThanOrEqual(220);
});

test('no tracked text files contain em-dashes', () => {
  const textExt = /\.(?:ts|tsx|js|mjs|cjs|html|css|json|jsonc|md|yml|yaml|txt|svg)$/;
  const offenders: string[] = [];
  for (const file of trackedFiles()) {
    if (!textExt.test(file)) continue;
    const abs = join(ROOT, file);
    if (!existsSync(abs)) continue;
    const text = readFileSync(abs, 'utf8');
    if (text.includes('\u2014')) {
      const line = text.slice(0, text.indexOf('\u2014')).split('\n').length;
      offenders.push(`${file}:${line}`);
    }
  }
  expect(offenders, 'Never use em-dashes: use comma, colon, period, or | as title separator').toEqual([]);
});

test('repository uses Bun only: no npm, yarn or pnpm lockfiles or invocations', () => {
  for (const lock of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']) {
    expect(existsSync(join(ROOT, lock)), `Remove ${lock} and use Bun`).toBe(false);
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
  for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
    expect(cmd, `package.json script "${name}" must use bun/bunx`).not.toMatch(/\b(?:npm|npx|yarn|pnpm)\b/);
  }
  for (const file of trackedFiles().filter((f) => f.startsWith('.github/workflows/'))) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    expect(text, `${file} must use bun/bunx`).not.toMatch(/\b(?:npm|npx|yarn|pnpm)\s+(?:install|ci|run|test|exec)\b/);
  }
});

test('recorded Utrop announcements stay local and default deploys build with RECORDINGS=0', () => {
  const audio = trackedFiles().filter((f) => f.startsWith('public/audio/'));
  const leaked = audio.filter((f) => !f.startsWith('public/audio/sfx/') && f !== 'public/audio/catalog.json' && f !== 'public/audio/README.md');
  expect(leaked, 'Utrop announcement clips must never be committed or shipped publicly').toEqual([]);
  expect(deployFlags(false, false)).toEqual({ LANDING_ONLY: '0', RECORDINGS: '0' });
});

test('public/ and src/ stay free of unapproved asset files', () => {
  const allowedPublic = new Set([
    'public/audio/README.md',
    'public/audio/catalog.json',
    'public/audio/sfx/README.md',
    'public/audio/sfx/klirr.mp3',
    'public/audio/sfx/nysning.mp3',
    'public/audio/sfx/suck.mp3',
    'public/favicon.svg',
    'public/manifest.webmanifest',
    'public/og.jpg',
    'public/og-sv.jpg',
    'public/og-en.jpg',
  ]);
  const unexpectedPublic = trackedFiles().filter((f) => f.startsWith('public/') && !allowedPublic.has(f));
  expect(unexpectedPublic, 'Generate geometry, textures and SFX at runtime instead of adding files to public/').toEqual([]);

  const unexpectedSrc = trackedFiles().filter((f) => f.startsWith('src/') && !/\.(?:ts|css|json)$/.test(f));
  expect(unexpectedSrc, 'Do not add binary or asset files to src/').toEqual([]);
});

test('src/game uses baked lighting and procedural geometry: no model loaders, lit PBR materials or extra lights', async () => {
  const bannedTokens = /\b(?:GLTFLoader|DRACOLoader|KTX2Loader|OBJLoader|FBXLoader|MeshStandardMaterial|MeshPhysicalMaterial|MeshPhongMaterial|PointLight|SpotLight|RectAreaLight|AmbientLight)\b/;
  const violations: string[] = [];
  for await (const file of new Glob('src/game/**/*.ts').scan(ROOT)) {
    const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const m = line.match(bannedTokens);
      if (m) violations.push(`${file}:${idx + 1} (${m[0]})`);
      if (/\bDirectionalLight\b/.test(line) && file !== 'src/game/bag.ts') {
        violations.push(`${file}:${idx + 1} (DirectionalLight only allowed in offscreen bag icon renderer)`);
      }
      if (/\bHemisphereLight\b/.test(line) && file !== 'src/game/boot.ts' && file !== 'src/game/bag.ts') {
        violations.push(`${file}:${idx + 1} (HemisphereLight only allowed in boot.ts and bag.ts)`);
      }
    });
  }
  expect(violations, 'Use procedural geometry, Section.light() baked vertex colors and MeshBasicMaterial').toEqual([]);
});

test('baked world materials in src/game/world/ pass through torchify for power cuts', async () => {
  const missing: string[] = [];
  for await (const file of new Glob('src/game/world/**/*.ts').scan(ROOT)) {
    if (file === 'src/game/world/sky.ts') continue;
    const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (
        /new\s+MeshBasicMaterial\s*\([^)]*vertexColors:\s*true/.test(line)
        && !/transparent:\s*true/.test(line)
        && !/\btorchify\s*\(/.test(line)
      ) {
        missing.push(`${file}:${idx + 1}`);
      }
    });
  }
  expect(missing, 'Wrap opaque baked world materials with torchify() from powerLights.ts').toEqual([]);
});

test('landing entry stays free of static game, network, three.js and Rapier imports', () => {
  const main = readFileSync(join(ROOT, 'src/main.ts'), 'utf8');
  const bad = staticImports(main).filter((spec) => spec.startsWith('./game') || spec.startsWith('./network') || spec === 'three' || spec === '@dimforge/rapier3d');
  expect(bad, 'Lazy-load game/ and network/ via dynamic import() to keep the landing page within budget').toEqual([]);
});

test('pure layout, landing and network data modules do not import three.js or Rapier', async () => {
  const files = ['src/game/routes.ts', 'src/game/feeds.ts', 'src/network/data.ts', 'src/network/geo.ts', 'src/network/terrain.ts'];
  for await (const f of new Glob('src/landing/**/*.ts').scan(ROOT)) files.push(f);
  const bad: string[] = [];
  for (const file of files) {
    const src = readFileSync(join(ROOT, file), 'utf8');
    for (const spec of staticImports(src)) {
      if (spec === 'three' || spec.startsWith('three/') || spec === '@dimforge/rapier3d') {
        bad.push(`${file} -> ${spec}`);
      }
    }
  }
  expect(bad, 'Keep landing, routes and network data modules free of three.js and Rapier').toEqual([]);
});

test('shared relay modules imported by worker/ stay compatible with Cloudflare Workers runtime', async () => {
  const queue = new Set<string>([
    'server/pose.ts',
    'server/feedCore.ts',
    'server/gtfsFeed.ts',
    'server/gtfs.ts',
    'server/perfCore.ts',
    'server/errorCore.ts',
    'server/limits.ts',
    'server/headers.ts',
  ]);
  for await (const wf of new Glob('worker/**/*.ts').scan(ROOT)) {
    for (const spec of staticImports(readFileSync(join(ROOT, wf), 'utf8'))) {
      if (spec.startsWith('../server/')) {
        const name = spec.replace(/^\.\.\//, '');
        queue.add(name.endsWith('.ts') ? name : `${name}.ts`);
      }
    }
  }
  const checked = new Set<string>();
  const bad: string[] = [];
  for (const file of queue) {
    if (checked.has(file) || !existsSync(join(ROOT, file))) continue;
    checked.add(file);
    const src = readFileSync(join(ROOT, file), 'utf8');
    const code = src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
    if (/\bBun\./.test(code)) bad.push(`${file}: uses Bun.* API`);
    for (const spec of staticImports(src)) {
      if (spec === 'three' || spec.startsWith('three/')) bad.push(`${file}: imports ${spec}`);
      if (spec.startsWith('node:')) bad.push(`${file}: imports ${spec}`);
      if (spec.includes('game/line')) bad.push(`${file}: imports game/line (use src/landing/lines instead)`);
      if (spec.startsWith('./') && file.startsWith('server/')) {
        const next = `server/${spec.slice(2)}`;
        queue.add(next.endsWith('.ts') ? next : `${next}.ts`);
      }
    }
  }
  expect(bad, 'Shared relay modules run in Cloudflare Workers: no Bun.*, node:*, three, or game/line').toEqual([]);
});

test('client code never polls upstream SL, weather, news or OSM APIs directly', async () => {
  const upstreamApi = /https?:\/\/(?:(?:transport|deviations)\.integration\.sl\.se|opendata\.samtrafiken\.se|api\.open-meteo\.com|opendata-download-warnings\.smhi\.se|api\.sr\.se|overpass-api\.de|api\.trafiklab\.se)\b/;
  const bad: string[] = [];
  for await (const file of new Glob('src/**/*.ts').scan(ROOT)) {
    if (file === 'src/game/feeds.ts') continue;
    const src = readFileSync(join(ROOT, file), 'utf8');
    if (staticImports(src).some((spec) => /(?:^|\/)feeds(?:\.ts)?$/.test(spec))) {
      bad.push(`${file}: imports src/game/feeds.ts (relay-only upstream URLs)`);
    }
    if (upstreamApi.test(src)) {
      bad.push(`${file}: references upstream API URL directly (route through relay /feeds/*)`);
    }
  }
  expect(bad, 'All live feeds go through the relay; never poll external APIs from src/').toEqual([]);
});

test('lazy builds in World.later add groups via this.add(), never this.group.add()', () => {
  const src = readFileSync(join(ROOT, 'src/game/world/world.ts'), 'utf8');
  const offenders: number[] = [];
  for (const match of src.matchAll(/this\.later\(/g)) {
    const start = match.index!;
    let depth = 0;
    let end = start;
    for (let i = start + 'this.later'.length; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) { end = i + 1; break; }
      }
    }
    const call = src.slice(start, end);
    if (/\bthis\.group\.add\s*\(/.test(call)) {
      offenders.push(src.slice(0, start).split('\n').length);
    }
  }
  expect(offenders, 'Use yield* this.add(...) inside World.later() so evicted sections free their groups').toEqual([]);
});

test('Cloudflare Worker daily budgets stay finite numbers in wrangler.jsonc', () => {
  const config = parseJsonc(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8'));
  const vars = (config.vars ?? {}) as Record<string, string>;
  for (const key of ['GHOST_BUDGET', 'DATA_BUDGET', 'FEED_BUDGET']) {
    const raw = vars[key];
    const num = Number(raw);
    expect(Number.isFinite(num) && num > 0, `wrangler.jsonc vars.${key} must be a finite positive number, got ${JSON.stringify(raw)}`).toBe(true);
  }
});

test('relay and ops secrets are never exposed with a VITE_ prefix', () => {
  const forbidden = /\bVITE_(?:TRAFIKLAB_(?:RT|STATIC)_KEY|NOTES_ADMIN_TOKEN|ALERT_URL|CF_OBS_TOKEN)\b/;
  const offenders: string[] = [];
  let scanned = 0;
  for (const file of trackedFiles()) {
    if (!/\.(?:ts|tsx|js|mjs|cjs|json|jsonc|html|env|yml|yaml)$/.test(file)) continue;
    if (file === 'tests/architecture.test.ts') continue;
    const abs = join(ROOT, file);
    if (!existsSync(abs)) continue;
    scanned++;
    const text = readFileSync(abs, 'utf8');
    if (forbidden.test(text)) offenders.push(file);
  }
  expect(scanned).toBeGreaterThan(0);
  expect(offenders, 'Never prefix relay/ops secrets with VITE_ (Vite inlines VITE_* into public client bundles)').toEqual([]);
});

test('runtime TypeScript stays free of explicit any and suppression comments', async () => {
  const offenders: string[] = [];
  let scanned = 0;
  for (const pattern of ['src/**/*.ts', 'server/**/*.ts', 'worker/**/*.ts']) {
    for await (const file of new Glob(pattern).scan(ROOT)) {
      scanned++;
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      lines.forEach((line, idx) => {
        const code = line.replace(/\/\/.*$/, '');
        if (/@ts-ignore|@ts-expect-error|\beslint-disable\b/.test(line) || /:\s*any\b|\bas\s+any\b/.test(code)) {
          offenders.push(`${file}:${idx + 1}`);
        }
      });
    }
  }
  expect(scanned).toBeGreaterThan(0);
  expect(offenders, 'Fix types cleanly instead of using any, @ts-ignore, @ts-expect-error, or eslint-disable').toEqual([]);
});
