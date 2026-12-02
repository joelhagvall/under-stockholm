import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { ART_FAQ, COMMUTER_FAQ, DRIVER_FAQ, FAQ, KYMLINGE_FAQ, NETWORK_FAQ, seoFiles, stationCatalog, WIKIDATA, type Lang } from '../scripts/seo';

const BASE = 'https://understockholm.com/';
const LAST_MOD = '2026-11-30';
const root = join(import.meta.dir, '..');

interface JsonLdNode {
  '@id'?: string;
  '@type'?: string | string[];
  [key: string]: unknown;
}

/** Collects every `@id` reference inside a JSON-LD value (objects with only `@id`). */
function collectRefs(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, out);
  } else if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === '@id' && typeof (value as { '@id': unknown })['@id'] === 'string') {
      out.push((value as { '@id': string })['@id']);
    } else {
      for (const v of Object.values(value)) collectRefs(v, out);
    }
  }
  return out;
}

function parseGraph(html: string): JsonLdNode[] {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  expect(match, 'JSON-LD script present').not.toBeNull();
  const parsed = JSON.parse(match![1]) as { '@context': string; '@graph': JsonLdNode[] };
  expect(parsed['@context']).toBe('https://schema.org');
  expect(Array.isArray(parsed['@graph'])).toBe(true);
  const defined = new Set(parsed['@graph'].map((n) => n['@id']).filter((id): id is string => typeof id === 'string'));
  for (const node of parsed['@graph']) {
    for (const ref of collectRefs(node)) expect(defined.has(ref), `JSON-LD @id ref resolves: ${ref}`).toBe(true);
  }
  return parsed['@graph'];
}

const hasType = (node: JsonLdNode, wanted: string) =>
  Array.isArray(node['@type']) ? node['@type'].includes(wanted) : node['@type'] === wanted;

const extractIds = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test('robots.txt welcomes crawlers and protects operational relay paths', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const robots = files['robots.txt'].body();
  expect(robots).toContain('User-agent: *');
  expect(robots).toContain('Allow: /');
  for (const path of ['/feeds/', '/notes', '/perf', '/errors', '/ghosts']) {
    expect(robots).toContain(`Disallow: ${path}`);
  }
  expect(robots).toContain(`Sitemap: ${BASE}sitemap.xml`);
  expect(robots).not.toContain('\u2014');
});

test('sitemap.xml covers all fourteen localized pages with lastmod, hreflang and images', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const xml = files['sitemap.xml'].body();
  expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
  for (const loc of [
    BASE,
    `${BASE}en/`,
    `${BASE}stationer/`,
    `${BASE}en/stations/`,
    `${BASE}kymlinge/`,
    `${BASE}en/kymlinge/`,
    `${BASE}natet/`,
    `${BASE}en/network/`,
    `${BASE}forarlage/`,
    `${BASE}en/driver-mode/`,
    `${BASE}konst/`,
    `${BASE}en/art-walk/`,
    `${BASE}pendeltag/`,
    `${BASE}en/commuter-trains/`,
  ]) {
    expect(xml).toContain(`<loc>${loc}</loc>`);
  }
  expect([...xml.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)].length).toBe(14);
  expect([...xml.matchAll(/<image:loc>https:\/\/understockholm\.com\/og(?:-sv|-en)?\.jpg<\/image:loc>/g)].length).toBeGreaterThanOrEqual(16);
  expect(xml).not.toContain('\u2014');
});

test('llms.txt and llms-full.txt follow llmstxt.org and cover all 153 stations + Kymlinge', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const summary = files['llms.txt'].body();
  const full = files['llms-full.txt'].body();
  const catalog = stationCatalog();

  expect(summary.startsWith('# Under Stockholm\n\n> ')).toBe(true);
  for (const url of [
    `${BASE}llms-full.txt`,
    `${BASE}en/`,
    `${BASE}stationer/`,
    `${BASE}en/stations/`,
    `${BASE}kymlinge/`,
    `${BASE}en/kymlinge/`,
    `${BASE}natet/`,
    `${BASE}en/network/`,
    `${BASE}forarlage/`,
    `${BASE}en/driver-mode/`,
    `${BASE}konst/`,
    `${BASE}en/art-walk/`,
    `${BASE}pendeltag/`,
    `${BASE}en/commuter-trains/`,
    `${BASE}index.md`,
    `${BASE}en/index.md`,
    `${BASE}stationer/index.md`,
    `${BASE}en/stations/index.md`,
    `${BASE}kymlinge/index.md`,
    `${BASE}en/kymlinge/index.md`,
    `${BASE}natet/index.md`,
    `${BASE}en/network/index.md`,
    `${BASE}forarlage/index.md`,
    `${BASE}en/driver-mode/index.md`,
    `${BASE}konst/index.md`,
    `${BASE}en/art-walk/index.md`,
    `${BASE}pendeltag/index.md`,
    `${BASE}en/commuter-trains/index.md`,
  ]) {
    expect(summary, `llms.txt links ${url}`).toContain(url);
  }
  expect(summary).toContain('X60');
  expect(full).toContain('X60');
  expect(full).toContain(`Lines: ${catalog.shownLines}`);
  expect(full).toContain(`Routes: ${catalog.routeCount}`);
  expect(summary).not.toContain('\u2014');
  expect(full).not.toContain('\u2014');
  // The metro's 100 and the commuter trains' 53 more (Farsta strand is both).
  expect(catalog.uniqueStations.length).toBe(153);
  // The copy that cannot read the catalog (the FAQ mirrored in the landing pages, the directory's captions) names the
  // metro's and the commuter trains' counts outright: they must stay the network's.
  expect([catalog.metroCount, catalog.railCount]).toEqual([100, 54]);
  // Blue, red, green and the commuter trains; 7 metro routes and 40, 41, 43 and 48.
  expect([catalog.shownLines, catalog.routeCount]).toEqual([4, 11]);
  for (const lang of ['sv', 'en'] as const) {
    const answer = FAQ[lang].map((f) => f.a).join(' ');
    expect(answer).toContain(`${catalog.metroCount} `);
    expect(answer).toContain(`${catalog.railCount} `);
  }
  for (const st of catalog.uniqueStations) {
    expect(full, `llms-full.txt includes ${st.name}`).toContain(`**${st.name}**`);
  }
  expect(full).toContain('**Kymlinge**');
  expect(full).toContain('Silverpilen');
  for (const lang of ['sv', 'en'] as const) {
    for (const item of FAQ[lang]) {
      expect(full).toContain(item.q);
      expect(full).toContain(item.a);
    }
  }
  expect(full).toContain('No copyrighted SL voice recordings');
});

test('Markdown mirrors exist for all fourteen pages and contain zero em-dashes', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const catalog = stationCatalog();
  for (const key of [
    'index.md',
    'en/index.md',
    'stationer/index.md',
    'en/stations/index.md',
    'kymlinge/index.md',
    'en/kymlinge/index.md',
    'natet/index.md',
    'en/network/index.md',
    'forarlage/index.md',
    'en/driver-mode/index.md',
    'konst/index.md',
    'en/art-walk/index.md',
    'pendeltag/index.md',
    'en/commuter-trains/index.md',
  ]) {
    const md = files[key].body();
    expect(md.startsWith('# '), key).toBe(true);
    expect(md, `${key} em-dash`).not.toContain('\u2014');
  }
  for (const key of ['index.md', 'en/index.md']) {
    expect(files[key].body(), `${key} mentions X60`).toContain('X60');
  }
  for (const key of ['stationer/index.md', 'en/stations/index.md']) {
    const md = files[key].body();
    for (const st of catalog.uniqueStations) expect(md, `${key} ${st.name}`).toContain(`**${st.name}**`);
    expect(md).toContain('**Kymlinge**');
  }
});

test('static station directory pages have valid SEO metadata, unique ids, all-line jump nav and full 154-item schema', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const landingOnlyFiles = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: true });
  const catalog = stationCatalog();

  for (const [lang, fileKey, selfUrl, altUrl, mdUrl] of [
    ['sv', 'stationer/index.html', `${BASE}stationer/`, `${BASE}en/stations/`, `${BASE}stationer/index.md`],
    ['en', 'en/stations/index.html', `${BASE}en/stations/`, `${BASE}stationer/`, `${BASE}en/stations/index.md`],
  ] as const) {
    const html = files[fileKey].body();
    expect(html).toContain(`<html lang="${lang}">`);
    expect(html).toContain(`<link rel="canonical" href="${selfUrl}" />`);
    expect(html).toContain(`hreflang="sv" href="${BASE}stationer/"`);
    expect(html).toContain(`hreflang="en" href="${BASE}en/stations/"`);
    expect(html).toContain(`hreflang="x-default" href="${BASE}stationer/"`);
    expect(html).toContain(`type="text/markdown" href="${mdUrl}"`);
    expect(html).toContain(`href="${BASE}llms.txt"`);
    expect(html).toContain('name="twitter:image:alt"');
    expect(html).toContain('max-image-preview:large');
    expect(html).toContain('--commuter: #f266a6;');
    expect(html).toContain('../kymlinge/');
    expect(html).not.toContain('\u2014');
    expect(html).not.toContain('%SITE_URL%');
    expect(html).not.toContain('%LAST_MOD%');
    expect(html).toContain('?station=');
    expect(landingOnlyFiles[fileKey].body()).not.toContain('?station=');
    expect(html).toContain(altUrl.endsWith('en/stations/') ? '../en/stations/' : '../../stationer/');
    for (const line of catalog.lines) {
      expect(html, `${fileKey} jump nav includes #line-${line.id}`).toContain(`href="#line-${line.id}"`);
    }

    const ids = extractIds(html);
    expect(new Set(ids).size, `${fileKey} unique HTML ids`).toBe(ids.length);
    const idSet = new Set(ids);

    const graph = parseGraph(html);
    expect(graph.some((n) => hasType(n, 'CollectionPage'))).toBe(true);
    expect(graph.some((n) => hasType(n, 'BreadcrumbList'))).toBe(true);
    const listNode = graph.find((n) => hasType(n, 'ItemList')) as {
      numberOfItems: number;
      itemListElement: Array<{ item: { '@type': string | string[]; url: string; name: string } }>;
    };
    expect(listNode.numberOfItems).toBe(catalog.uniqueStations.length + 1);
    const byName = new Map(listNode.itemListElement.map((e) => [e.item.name, e.item]));
    expect(byName.get('T-Centralen')?.['@type']).toBe('SubwayStation');
    expect(byName.get('Stockholm City')?.['@type']).toBe('TrainStation');
    expect(byName.get('Farsta strand')?.['@type']).toEqual(['SubwayStation', 'TrainStation']);
    for (const entry of listNode.itemListElement) {
      const hash = entry.item.url.split('#')[1];
      expect(idSet.has(hash), `${fileKey} anchor #${hash} exists`).toBe(true);
    }
  }
});

test('static guide pages (Kymlinge, 3D network, driver mode, art walk, commuter trains) have valid SEO metadata, unique ids, exact FAQ sync and valid station play links', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const landingOnlyFiles = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: true });
  const validStations = new Set(stationCatalog().uniqueStations.map((s) => s.name));

  const cases = [
    { lang: 'sv' as const, fileKey: 'kymlinge/index.html', svSlug: 'kymlinge/', enSlug: 'en/kymlinge/', faq: KYMLINGE_FAQ.sv, playHref: '?station=Hallonbergen', forbidHref: '?station=Kymlinge' },
    { lang: 'en' as const, fileKey: 'en/kymlinge/index.html', svSlug: 'kymlinge/', enSlug: 'en/kymlinge/', faq: KYMLINGE_FAQ.en, playHref: '?station=Hallonbergen', forbidHref: '?station=Kymlinge' },
    { lang: 'sv' as const, fileKey: 'natet/index.html', svSlug: 'natet/', enSlug: 'en/network/', faq: NETWORK_FAQ.sv, playHref: '../?natet', forbidHref: null },
    { lang: 'en' as const, fileKey: 'en/network/index.html', svSlug: 'natet/', enSlug: 'en/network/', faq: NETWORK_FAQ.en, playHref: '../?natet', forbidHref: null },
    { lang: 'sv' as const, fileKey: 'forarlage/index.html', svSlug: 'forarlage/', enSlug: 'en/driver-mode/', faq: DRIVER_FAQ.sv, playHref: '?station=T-Centralen', forbidHref: null },
    { lang: 'en' as const, fileKey: 'en/driver-mode/index.html', svSlug: 'forarlage/', enSlug: 'en/driver-mode/', faq: DRIVER_FAQ.en, playHref: '?station=T-Centralen', forbidHref: null },
    { lang: 'sv' as const, fileKey: 'konst/index.html', svSlug: 'konst/', enSlug: 'en/art-walk/', faq: ART_FAQ.sv, playHref: '?station=T-Centralen', forbidHref: null },
    { lang: 'en' as const, fileKey: 'en/art-walk/index.html', svSlug: 'konst/', enSlug: 'en/art-walk/', faq: ART_FAQ.en, playHref: '?station=T-Centralen', forbidHref: null },
    { lang: 'sv' as const, fileKey: 'pendeltag/index.html', svSlug: 'pendeltag/', enSlug: 'en/commuter-trains/', faq: COMMUTER_FAQ.sv, playHref: '?station=Stockholm%20City', forbidHref: null },
    { lang: 'en' as const, fileKey: 'en/commuter-trains/index.html', svSlug: 'pendeltag/', enSlug: 'en/commuter-trains/', faq: COMMUTER_FAQ.en, playHref: '?station=Stockholm%20City', forbidHref: null },
  ];

  for (const c of cases) {
    const html = files[c.fileKey].body();
    const selfUrl = `${BASE}${c.lang === 'sv' ? c.svSlug : c.enSlug}`;
    const mdUrl = `${selfUrl}index.md`;
    expect(html).toContain(`<html lang="${c.lang}">`);
    expect(html).toContain(`<link rel="canonical" href="${selfUrl}" />`);
    expect(html).toContain(`hreflang="sv" href="${BASE}${c.svSlug}"`);
    expect(html).toContain(`hreflang="en" href="${BASE}${c.enSlug}"`);
    expect(html).toContain(`hreflang="x-default" href="${BASE}${c.svSlug}"`);
    expect(html).toContain(`type="text/markdown" href="${mdUrl}"`);
    expect(html).toContain(`href="${BASE}llms.txt"`);
    expect(html).toContain(c.playHref);
    if (c.forbidHref) expect(html).not.toContain(c.forbidHref);
    for (const match of html.matchAll(/\?station=([^"&]+)/g)) {
      const stationName = decodeURIComponent(match[1]);
      expect(validStations.has(stationName), `${c.fileKey} ?station=${stationName} exists in NETWORK`).toBe(true);
    }
    expect(landingOnlyFiles[c.fileKey].body()).not.toContain('class="cta"');
    expect(landingOnlyFiles[c.fileKey].body()).not.toContain('?station=');
    expect(html).not.toContain('\u2014');

    const title = html.match(/<title>([^<]+)<\/title>/)![1];
    const desc = html.match(/<meta name="description" content="([^"]+)"/)![1];
    expect(title.length, `${c.fileKey} title`).toBeGreaterThanOrEqual(30);
    expect(title.length, `${c.fileKey} title`).toBeLessThanOrEqual(65);
    expect(desc.length, `${c.fileKey} desc`).toBeGreaterThanOrEqual(110);
    expect(desc.length, `${c.fileKey} desc`).toBeLessThanOrEqual(165);

    const ids = extractIds(html);
    expect(new Set(ids).size, `${c.fileKey} unique HTML ids`).toBe(ids.length);

    const graph = parseGraph(html);
    expect(graph.some((n) => hasType(n, 'WebPage'))).toBe(true);
    expect(graph.some((n) => hasType(n, 'BreadcrumbList'))).toBe(true);
    const faqNode = graph.find((n) => hasType(n, 'FAQPage')) as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faqNode.mainEntity.map((i) => ({ q: i.name, a: i.acceptedAnswer.text }))).toEqual([...c.faq]);
    const visiblePairs = [...html.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => ({
      q: m[1].trim(),
      a: m[2].trim(),
    }));
    expect(visiblePairs).toEqual([...c.faq]);
  }
});

test('landing pages have complete Knowledge Graph, Wikidata links, synced counts and exact 3-way FAQ sync', async () => {
  const catalog = stationCatalog();
  for (const [lang, relPath, mdPath] of [
    ['sv', 'index.html', 'index.md'],
    ['en', 'en/index.html', 'en/index.md'],
  ] as Array<[Lang, string, string]>) {
    const html = await Bun.file(join(root, relPath)).text();
    expect(html, `${relPath} em-dash`).not.toContain('\u2014');
    expect(html).toContain('name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"');
    expect(html).toContain(`type="text/markdown" href="%SITE_URL%${mdPath}"`);
    expect(html).toContain('type="text/plain" href="%SITE_URL%llms.txt"');
    expect(html).toContain(lang === 'sv' ? './stationer/' : './stations/');
    expect(html).toContain(lang === 'sv' ? './pendeltag/' : './commuter-trains/');
    expect(html).toContain(lang === 'sv' ? './konst/' : './art-walk/');
    expect(html).toContain(lang === 'sv' ? './natet/' : './network/');
    expect(html).toContain(lang === 'sv' ? './forarlage/' : './driver-mode/');
    expect(html).toContain('./kymlinge/');
    // Guard against stale metro-only counts on landing copy or directory links.
    expect(html).toContain(String(catalog.uniqueStations.length));
    expect(html).toContain(String(catalog.metroCount));
    expect(html).toContain(String(catalog.railCount));
    expect(html).toContain('X60');
    expect(html).not.toContain('Alla 100 stationer');
    expect(html).not.toContain('All 100 stations');
    expect(html).not.toContain('Se alla 100 stationer');
    expect(html).not.toContain('See all 100 stations');
    // Guard against the removed pause-menu real-trains toggle creeping back into landing copy.
    expect(html).not.toContain('Stänger du av riktiga tåg i pausmenyn');
    expect(html).not.toContain('Turn real trains off in the pause menu');

    const title = html.match(/<title>([^<]+)<\/title>/)![1];
    const desc = html.match(/<meta name="description" content="([^"]+)"/)![1];
    expect(title.length).toBeGreaterThanOrEqual(30);
    expect(title.length).toBeLessThanOrEqual(65);
    expect(desc.length).toBeGreaterThanOrEqual(110);
    expect(desc.length).toBeLessThanOrEqual(165);
    expect(desc).toContain(String(catalog.metroCount));
    expect(desc).toContain(String(catalog.railCount));

    const ids = extractIds(html);
    expect(new Set(ids).size, `${relPath} unique HTML ids`).toBe(ids.length);

    const graph = parseGraph(html);
    const pageNode = graph.find((n) => hasType(n, 'WebPage')) as { dateModified?: string; speakable?: unknown };
    expect(pageNode.dateModified).toBe('%LAST_MOD%');
    expect(pageNode.speakable).toBeDefined();

    const gameNode = graph.find((n) => hasType(n, 'VideoGame') && hasType(n, 'WebApplication')) as {
      about?: Array<{ sameAs?: string }>;
      featureList?: string[];
      codeRepository?: string;
    };
    expect(gameNode).toBeDefined();
    expect(gameNode.codeRepository).toBe('https://github.com/joelhagvall/under-stockholm');
    expect(gameNode.featureList?.length).toBeGreaterThanOrEqual(5);
    const sameAs = new Set((gameNode.about ?? []).map((x) => x.sameAs));
    for (const uri of [
      WIKIDATA.stockholmMetro,
      WIKIDATA.commuterRail,
      WIKIDATA.stockholm,
      WIKIDATA.tCentralen,
      WIKIDATA.kymlinge,
      WIKIDATA.silverpilen,
      WIKIDATA.c20,
      WIKIDATA.c30,
      WIKIDATA.x60,
    ]) {
      expect(sameAs.has(uri), `${relPath} links Wikidata ${uri}`).toBe(true);
    }

    // Exact 3-way FAQ sync: scripts/seo.ts FAQ === JSON-LD FAQPage === visible HTML <details>.
    const faqNode = graph.find((n) => hasType(n, 'FAQPage')) as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    const faqPairs = faqNode.mainEntity.map((item) => ({ q: item.name, a: item.acceptedAnswer.text }));
    expect(faqPairs).toEqual([...FAQ[lang]]);

    const faqSection = html.match(/<section class="menu-section menu-faq"[\s\S]*?<\/section>/)![0];
    const visiblePairs = [...faqSection.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => ({
      q: m[1].trim(),
      a: m[2].trim(),
    }));
    expect(visiblePairs).toEqual([...FAQ[lang]]);
  }
});

test('English web app manifest is valid and localized', () => {
  const files = seoFiles({ base: () => BASE, lastMod: LAST_MOD, landingOnly: false });
  const manifest = JSON.parse(files['en/manifest.webmanifest'].body()) as { lang: string; name: string; icons: unknown[] };
  expect(manifest.lang).toBe('en');
  expect(manifest.name).toBe('Under Stockholm');
  expect(manifest.icons.length).toBe(4);
});
