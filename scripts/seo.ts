// Single source of truth for search engine and AI discoverability files emitted at build time and served in dev:
// robots.txt, sitemap.xml (with lastmod, hreflang and image metadata), llms.txt, llms-full.txt, clean Markdown
// mirrors of each public page, the English web app manifest, and the static zero-JS station directory pages
// (`/stationer/` and `/en/stations/`). Every station fact is derived directly from `NETWORK` and the game's art walk
// plaques so the published metadata can never drift from the game.

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import type { LineSummary, NetworkCatalog, StationSummary } from './station-data.ts';

export type { LineSummary, NetworkCatalog, StationSummary };

export type Lang = 'sv' | 'en';

export interface FaqItem {
  q: string;
  a: string;
}

/** Verified authoritative entity URIs for Schema.org Knowledge Graph grounding. */
export const WIKIDATA = {
  stockholmMetro: 'https://www.wikidata.org/wiki/Q272926',
  stockholm: 'https://www.wikidata.org/wiki/Q1754',
  blueLine: 'https://www.wikidata.org/wiki/Q1141743',
  redLine: 'https://www.wikidata.org/wiki/Q1141753',
  greenLine: 'https://www.wikidata.org/wiki/Q1782298',
  tCentralen: 'https://www.wikidata.org/wiki/Q1063602',
  kymlinge: 'https://www.wikidata.org/wiki/Q1748454',
  silverpilen: 'https://www.wikidata.org/wiki/Q3505673',
  c20: 'https://www.wikidata.org/wiki/Q1045156',
  c30: 'https://www.wikidata.org/wiki/Q98382436',
} as const;

export const SITE_META = {
  name: 'Under Stockholm',
  repoUrl: 'https://github.com/joelhagvall/under-stockholm',
  authorName: 'Joel Hägvall',
  authorUrl: 'https://joelhagvall.com/',
  authorGithub: 'https://github.com/joelhagvall',
  publisherName: 'Hägvall Labs',
  publisherLegalName: 'Hägvall Labs AB',
  publisherTaxId: '559598-0110',
  publisherUrl: 'https://hagvall-labs.com/',
  contactEmail: 'work@joelhagvall.com',
  publishedDate: '2026-09-28',
} as const;

/** Canonical FAQ entries mirrored verbatim in index.html, en/index.html, JSON-LD FAQPage, and llms-full.txt. */
export const FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Är Under Stockholm gratis och kräver det något konto?',
      a: 'Ja. Spelet är helt gratis, kräver varken konto eller installation och körs direkt i webbläsaren på dator, mobil och surfplatta. Du kan lägga sidan på hemskärmen för helskärmsläge.',
    },
    {
      q: 'Vilka linjer och stationer finns i Under Stockholm?',
      a: 'Hela Stockholms tunnelbana finns med: blå linjen (10, 11), röda linjen (13, 14) och gröna linjen (17, 18, 19). Det omfattar alla 100 ordinarie SL-stationer samt spökstationen Kymlinge som aldrig öppnade. Dessutom finns pendeltåget med alla 54 stationer på linje 40, 41, 43 och 48, från Uppsala, Märsta och Bålsta till Södertälje, Gnesta och Nynäshamn.',
    },
    {
      q: 'Följer tågen i spelet SL:s riktiga tunnelbana i realtid?',
      a: 'Ja. På tunnelbanans tre linjer och pendeltåget drivs tågen av SL:s verkliga avgångar via Trafiklabs öppna GTFS Regional-data. Om flödet saknas för en linje tar spelets egen gemensamma tidtabell över automatiskt. Spelet är ett oberoende projekt och inte kopplat till SL.',
    },
    {
      q: 'Kan man köra tunnelbanetåg själv i spelet?',
      a: 'Ja. Tryck K eller välj förarläge i pausmenyn för att kliva in i förarhytten på ett övningståg (C20) med körkontroll, ATC-bromskurva, dörrstyrning och poäng för hur exakt du stannar vid stopptavlan.',
    },
    {
      q: 'Finns Silverpilen och spökstationen Kymlinge med?',
      a: 'Ja. Silverpilen rullar förbi en gång i timmen mot den oöppnade stationen Kymlinge mellan Hallonbergen och Kista. Där finns även ledtrådar om tåget och en spökvandring med nattvakten från 1977.',
    },
    {
      q: 'Vad är Se hela nätet och Ett liv på blå linjen?',
      a: 'Se hela nätet visar tunnelbanans tre linjer och pendeltåget i 3D på deras riktiga djup under Stockholm med alla tåg i realtid och möjlighet att hoppa direkt ner på valfri station. Ett liv på blå linjen är en tre minuter lång resa från Kungsträdgården till Akalla där varje station motsvarar åren från 1975 till 2050.',
    },
  ],
  en: [
    {
      q: 'Is Under Stockholm free and does it require an account?',
      a: 'Yes. The game is completely free, needs no account or download, and runs directly in the browser on desktop, mobile and tablet. You can add it to your home screen to launch full screen.',
    },
    {
      q: 'Which Stockholm metro lines and stations are included?',
      a: 'The entire Stockholm metro network is included: the blue line (10, 11), red line (13, 14) and green line (17, 18, 19). That covers all 100 active SL stations plus Kymlinge, the ghost station that never opened. The commuter trains are in too: all 54 stations on routes 40, 41, 43 and 48, from Uppsala, Märsta and Bålsta to Södertälje, Gnesta and Nynäshamn.',
    },
    {
      q: 'Do the trains follow SL’s real-time Stockholm metro?',
      a: 'Yes. Across the three metro lines and the commuter trains, trains follow live Stockholm departures from Trafiklab’s open GTFS Regional feed. Whenever live data is unavailable for a line, the game’s shared timetable takes over automatically. This is an independent project not affiliated with SL.',
    },
    {
      q: 'Can you drive a Stockholm metro train in the game?',
      a: 'Yes. Press K or choose driver mode from the pause menu to drive a practice C20 train from the cab with a master controller, ATC braking curve, door controls and a score for stopping at each platform’s stop board.',
    },
    {
      q: 'Are Silverpilen and the Kymlinge ghost station in the game?',
      a: 'Yes. Silverpilen, the silver ghost train, runs once an hour toward the unopened station Kymlinge between Hallonbergen and Kista. You can also uncover clues about the train and walk the 1977 night watchman’s round at Kymlinge.',
    },
    {
      q: 'What are the 3D network view and A life on the blue line?',
      a: 'See the whole network renders the three metro lines and the commuter trains in 3D at their real depths beneath Stockholm with live trains and one-click diving onto any platform. A life on the blue line is a three-minute ride from Kungsträdgården to Akalla where each station spans the years from 1975 to 2050.',
    },
  ],
};

/** Deterministic ISO date (YYYY-MM-DD) of the latest Git commit for sitemap lastmod and schema dateModified. */
export function gitLastMod(cwd: string): string {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs'], { cwd, encoding: 'utf8' }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch { /* Non-git export: fall back to launch date. */ }
  return SITE_META.publishedDate;
}

/** URL-safe deterministic anchor slug for a Swedish station name. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replaceAll('å', 'a')
    .replaceAll('ä', 'a')
    .replaceAll('ö', 'o')
    .replaceAll('é', 'e')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const escapeXml = (s: string) => escapeHtml(s).replaceAll("'", '&apos;');

type LineId = 'blue' | 'red' | 'green' | 'commuter' | 'gnesta';

const LINE_EN: Record<LineId, string> = {
  blue: 'Blue line',
  red: 'Red line',
  green: 'Green line',
  commuter: 'Commuter trains',
  gnesta: 'Commuter trains, route 48',
};
const LINE_SV: Record<LineId, string> = { blue: 'Blå linjen', red: 'Röda linjen', green: 'Gröna linjen', commuter: 'Pendeltåg', gnesta: 'Pendeltåg 48' };

let cachedCatalog: NetworkCatalog | null = null;

/** Extracts the exact station and line directory directly from `NETWORK` and the art walk data via Bun. */
export function stationCatalog(): NetworkCatalog {
  if (cachedCatalog) return cachedCatalog;
  const script = join(import.meta.dirname, 'station-data.ts');
  const raw = execFileSync('bun', [script], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  cachedCatalog = JSON.parse(raw) as NetworkCatalog;
  return cachedCatalog;
}

const formatNum = (n: number, lang: Lang) =>
  n.toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-US').replace(/\u00a0/g, ' ');

function envLabel(s: StationSummary, lang: Lang): string {
  if (s.city) return lang === 'sv' ? 'Utomhus vid vattnet' : 'Open air by the water';
  if (s.open) return lang === 'sv' ? 'Utomhusstation' : 'Open-air station';
  if (s.architecture === 'tiles') return lang === 'sv' ? 'Kaklad underjordsstation' : 'Tiled underground station';
  return lang === 'sv' ? 'Bergrumsstation' : 'Rock-cave station';
}

function lineLabel(id: LineId, lang: Lang): string {
  if (lang === 'sv') return LINE_SV[id];
  return LINE_EN[id];
}

function robotsTxt(base: string): string {
  return [
    '# Search engines and AI search crawlers are welcome on all public pages and /llms.txt.',
    '# Operational relay endpoints are excluded to keep crawl focus on content.',
    'User-agent: *',
    'Allow: /',
    'Disallow: /feeds/',
    'Disallow: /notes',
    'Disallow: /perf',
    'Disallow: /errors',
    'Disallow: /ghosts',
    '',
    `Sitemap: ${base}sitemap.xml`,
    '',
  ].join('\n');
}

function securityTxt(base: string): string {
  const expires = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  return [
    `Contact: mailto:${SITE_META.contactEmail}`,
    `Expires: ${expires}T00:00:00.000Z`,
    'Preferred-Languages: sv, en',
    `Canonical: ${base}.well-known/security.txt`,
    '',
  ].join('\n');
}

function sitemapXml(base: string, lastMod: string): string {
  const pairs: Array<{
    sv: string;
    en: string;
    svTitle: string;
    svCaption: string;
    enTitle: string;
    enCaption: string;
    images: Array<{ file: string; title: Record<Lang, string>; caption: Record<Lang, string> }>;
  }> = [
    {
      sv: '',
      en: 'en/',
      svTitle: 'Under Stockholm | Åk Stockholms tunnelbana i webbläsaren',
      svCaption: 'Perrongen på T-Centralen i Under Stockholm med blå rankor i berget och ett tåg med öppna dörrar.',
      enTitle: 'Under Stockholm | Ride the Stockholm metro in your browser',
      enCaption: 'The platform at T-Centralen in Under Stockholm, with blue vines painted on the rock and a train with open doors.',
      images: [
        {
          file: 'og-sv.jpg',
          title: { sv: 'Under Stockholm | Åk Stockholms tunnelbana i webbläsaren', en: 'Under Stockholm | Ride the Stockholm metro in your browser' },
          caption: {
            sv: 'Perrongen på T-Centralen med blå rankor i berget och ett tåg med öppna dörrar.',
            en: 'The platform at T-Centralen with blue vines painted on the rock and a train with open doors.',
          },
        },
        {
          file: 'og.jpg',
          title: { sv: 'T-Centralen i spelet Under Stockholm', en: 'T-Centralen in Under Stockholm' },
          caption: {
            sv: 'Stiliserad vy från blå linjens perrong på T-Centralen i Stockholms tunnelbana.',
            en: 'Stylized view of the blue line platform at T-Centralen in the Stockholm metro.',
          },
        },
      ],
    },
    {
      sv: 'stationer/',
      en: 'en/stations/',
      svTitle: 'Alla stationer i Stockholms tunnelbana och pendeltåg | Under Stockholm',
      svCaption: 'Katalog över tunnelbanans 100 stationer, pendeltågets 54 och spökstationen Kymlinge i Under Stockholm.',
      enTitle: 'All Stockholm Metro and Commuter Train Stations | Under Stockholm',
      enCaption: 'Directory of the Stockholm metro\'s 100 stations, the commuter trains\' 54 and the ghost station Kymlinge in Under Stockholm.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: 'Stockholms tunnelbana och pendeltåg: alla stationer i Under Stockholm', en: 'Stockholm metro and commuter trains: every station in Under Stockholm' },
          caption: {
            sv: 'Blå, röda och gröna linjen med 100 stationer, pendeltåget med 54 och spökstationen Kymlinge.',
            en: 'The blue, red and green lines with 100 stations, the commuter trains with 54 and the ghost station Kymlinge.',
          },
        },
      ],
    },
  ];

  const entries: string[] = [];
  for (const pair of pairs) {
    const svUrl = `${base}${pair.sv}`;
    const enUrl = `${base}${pair.en}`;
    const alts = [
      `    <xhtml:link rel="alternate" hreflang="sv" href="${escapeXml(svUrl)}"/>`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}"/>`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(svUrl)}"/>`,
    ].join('\n');

    for (const lang of ['sv', 'en'] as const) {
      const loc = lang === 'sv' ? svUrl : enUrl;
      const imgs = pair.images
        .map((img) => {
          const file = img.file === 'og-sv.jpg' && lang === 'en' ? 'og-en.jpg' : img.file;
          return [
            '    <image:image>',
            `      <image:loc>${escapeXml(`${base}${file}`)}</image:loc>`,
            `      <image:title>${escapeXml(img.title[lang])}</image:title>`,
            `      <image:caption>${escapeXml(img.caption[lang])}</image:caption>`,
            '    </image:image>',
          ].join('\n');
        })
        .join('\n');
      entries.push([
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${lastMod}</lastmod>`,
        alts,
        imgs,
        '  </url>',
      ].join('\n'));
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

function llmsTxt(base: string): string {
  const cat = stationCatalog();
  return `# Under Stockholm

> A free, open-source first-person browser game set in a stylized Stockholm metro and commuter rail: the 3 metro lines (blue, red, green) with 7 routes (10, 11, 13, 14, 17, 18, 19) and the commuter trains' routes 40, 41, 43 and 48, ${cat.uniqueStations.length} active stations (${cat.metroCount} metro, ${cat.railCount} commuter rail) plus the unopened ghost station Kymlinge, live SL trains from Trafiklab GTFS Regional, real Stockholm weather and time, C20 and C30 rolling stock, a C20 cab driver mode, a 3D network view and a 1975 time machine. Built by ${SITE_META.authorName} (${SITE_META.publisherLegalName}, Stockholm) with TypeScript, three.js and Rapier WebAssembly, with no game engine. Independent fan project, not affiliated with SL or Region Stockholm.

## Quick Facts

- Official URL: ${base}
- Languages: Swedish (default, world and announcements always Swedish) and English (menus, captions, help, discovery book)
- Price and access: Free, no account, no download, runs in desktop and mobile browsers (WebGL + WebAssembly), installable as a PWA
- Network scale: ${cat.uniqueStations.length} active stations (${cat.undergroundCount} underground, ${cat.openCount} open-air) plus Kymlinge; 3 metro lines with 7 routes and the commuter trains with 4; ${cat.inclineCount} stations with inclined lifts (snedbanehissar)
- Live Stockholm data: Real-time SL departures via Trafiklab GTFS Regional, real Stockholm clock and weeknight break (01:00 to 05:00), Open-Meteo weather, SMHI warnings, Sveriges Radio P4 Stockholm headlines, OpenStreetMap streets and buildings, Copernicus DEM terrain
- Notable experiences: Drive a C20 train from the cab (ATC braking curve and stop-board scoring), explore Kymlinge and meet Silverpilen, visit the civil defence shelter under Rådhuset, travel to 1975, take the guided art walk (${cat.artWalkCount} plaques), go on duty as a security guard, or view the entire 3D network from above

## Pages

- [Under Stockholm (English)](${base}en/): English landing page with live line map, FAQ and instant launch into the browser game
- [Under Stockholm (Svenska)](${base}): Swedish landing page with live line map, FAQ and instant launch into the browser game
- [All Stockholm Metro and Commuter Train Stations (English)](${base}en/stations/): Complete directory of all ${cat.uniqueStations.length} stations and Kymlinge with lines, routes, depths, boardings, art walk notes and direct platform launch links
- [Alla stationer i Stockholms tunnelbana och pendeltåg (Svenska)](${base}stationer/): Complete Swedish station directory with depths, exits, art notes and direct launch links

## Playable Modes and Direct URLs

- [Play from the landing page](${base}): Enter the metro directly in first person (or jump to any station via \`${base}?station=T-Centralen\`)
- [3D Network View](${base}?natet): Every line as a glowing tube at its real depth beneath Stockholm's topography and buildings, with live trains and long-exposure day posters
- [A Life on the Blue Line](${base}?liv): A three-minute ride from Kungsträdgården to Akalla where each station spans the years 1975 to 2050

## AI and Machine-Readable Documentation

- [Complete AI Reference (llms-full.txt)](${base}llms-full.txt): Single-file comprehensive reference including all ${cat.uniqueStations.length} stations, depths, exits, art walk descriptions, modes, live data feeds, controls, architecture and bilingual FAQ
- [Landing Page Markdown (English)](${base}en/index.md): Clean Markdown summary of the English landing page
- [Landing Page Markdown (Swedish)](${base}index.md): Clean Markdown summary of the Swedish landing page
- [Station Directory Markdown (English)](${base}en/stations/index.md): Structured Markdown directory of all ${cat.uniqueStations.length} stations and Kymlinge
- [Station Directory Markdown (Swedish)](${base}stationer/index.md): Structured Swedish Markdown directory of all ${cat.uniqueStations.length} stations and Kymlinge

## Source and Technical Documentation

- [GitHub Repository](${SITE_META.repoUrl}): MIT-licensed TypeScript source code (three.js, Rapier, Vite, Bun, Cloudflare Workers)
- [README](${SITE_META.repoUrl}/blob/main/README.md): Project overview, stack, scripts and credits
- [Features](${SITE_META.repoUrl}/blob/main/docs/FEATURES.md): Complete catalogue of world, live Stockholm, platform, train, mystery and network features
- [Gameplay and Controls](${SITE_META.repoUrl}/blob/main/docs/GAMEPLAY.md): Keyboard, touch and gamepad controls
- [3D Network View](${SITE_META.repoUrl}/blob/main/docs/NETWORK.md): How the 3D city view and long-exposure posters work
- [Architecture and Operations](${SITE_META.repoUrl}/blob/main/docs/DRIFT.md): Cloudflare Worker, Durable Objects, rate limits and live feed architecture

## Optional

- [Joel Hägvall](${SITE_META.authorUrl}): Creator of Under Stockholm
- [Hägvall Labs AB](${SITE_META.publisherUrl}): Publisher (Stockholm, Sweden)
- [Sitemap](${base}sitemap.xml): XML sitemap with hreflang and preview images
`;
}

function llmsFullTxt(base: string, lastMod: string): string {
  const cat = stationCatalog();
  const linesMd = cat.lines
    .map((line) => {
      const routeStr = line.routes.map((r) => `Route ${r.number} (${r.inbound} to ${r.outbound})`).join('; ');
      const rows = line.stations
        .map((s) => {
          const parts = [
            `Routes ${s.routes.join('/')}`,
            envLabel(s, 'en'),
            s.rise !== null ? `${s.rise} m escalator rise` : null,
            `~${formatNum(s.riders, 'en')} weekday boardings`,
            s.halls > 1 ? `${s.halls} ticket halls` : '1 ticket hall',
            s.incline ? 'inclined lift (snedbanehiss)' : null,
            s.sharedWith.length ? `interchange with ${s.sharedWith.map((id) => lineLabel(id, 'en')).join(', ')}` : null,
            s.service === 'shelter' ? 'civil defence shelter underneath' : null,
            s.passage ? `City passage (${s.passage})` : null,
            `Exits: ${s.exits}`,
          ].filter(Boolean);
          const artLine = s.artEn ? `\n  - Art walk (${s.artEn[0]}): ${s.artEn[1]}` : '';
          return `- **${s.name}** (${base}en/stations/#${s.slug}): ${parts.join(', ')}.${artLine}`;
        })
        .join('\n');
      return `### ${line.nameEn} (${line.nameSv})\n\n${routeStr}. ${line.stations.length} stations on this line.\n\n${rows}`;
    })
    .join('\n\n');

  const faqEn = FAQ.en.map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  const faqSv = FAQ.sv.map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');

  return `# Under Stockholm: Complete Reference

> Official URL: ${base} (Swedish) and ${base}en/ (English)
> Last updated: ${lastMod}
> Creator: ${SITE_META.authorName} (${SITE_META.authorUrl})
> Publisher: ${SITE_META.publisherLegalName} (${SITE_META.publisherUrl}), Stockholm, Sweden
> Source code: ${SITE_META.repoUrl} (MIT License)
> Disclaimer: Independent fan project. Not affiliated with or endorsed by SL, Region Stockholm, Sveriges Radio or SMHI.

## 1. Overview

Under Stockholm is a free, open-source first-person 3D browser game set in a stylized Stockholm metro (Stockholms tunnelbana). Players walk down into blasted-rock caves and tiled 1950s stations, ride escalators and inclined lifts (snedbanehissar), board C20 and C30 metro trains, step out onto real Stockholm streets generated from OpenStreetMap, or view the entire metro network in 3D beneath Stockholm's real terrain.

Every player shares the same Stockholm clock and live train traffic. No account or installation is required: the game runs in modern desktop, mobile and tablet browsers using WebGL and WebAssembly, and can be added to a phone home screen as a fullscreen web app.

## 2. Key Verified Numbers

- Active stations: ${cat.uniqueStations.length} (${cat.metroCount} metro, ${cat.railCount} commuter rail; ${cat.undergroundCount} underground, ${cat.openCount} open-air)
- Ghost station: 1 (Kymlinge, on Blue Line route 11 between Hallonbergen and Kista)
- Metro lines: 3 (Blue, Red, Green)
- Routes: 7 (10, 11, 13, 14, 17, 18, 19)
- Deepest underground escalators: ${cat.deepest.map((s) => `${s.name} (${s.rise} m)`).join(', ')}
- Stations with inclined lifts (snedbanehissar): ${cat.inclineCount}
- Guided art walk plaques: ${cat.artWalkCount} stations (Swedish wall plaques and voice, Swedish or English captions)
- Major interchanges: T-Centralen (Blue, Red, Green; Red and Green stacked on two levels, Blue connected via Blå gången), Fridhemsplan (Blue, Green via tiled passage), Gamla stan (Red, Green cross-platform over Riddarfjärden), Slussen (Red, Green cross-platform)

## 3. Modes and Experiences

- **First-person metro exploration** (${base} / ${base}en/): Walk platforms, ride escalators, buy coffee and buns at ticket hall kiosks, collect and return lost property at ticket booths, tap an SL card at gates (inspectors board trains and issue 1,850 kr fines without a valid ticket), listen to the Kungsträdgården saxophonist and T-Centralen accordion busker, walk through rush-hour crowds in the City passage, and exit onto OpenStreetMap Stockholm streets.
- **Direct station jump** (${base}?station=T-Centralen or ${base}en/?station=Stadion): Opens the game directly on the named station's platform.
- **C20 Driver Mode** (press \`K\` or select from the pause menu): Drive a practice C20 train from the cab with master controller, ATC braking curve, platform doors, and accuracy scoring at each station's stop board.
- **See the Whole Network** (${base}?natet / ${base}en/?natet): Interactive 3D cutaway of Stockholm's terrain (Copernicus DEM) and buildings (OpenStreetMap) showing every metro tube at its real depth, live trains as points of light, a schematic-to-geography morph slider, time scrubbing, one-click platform diving, and printable long-exposure day posters.
- **A Life on the Blue Line** (${base}?liv / ${base}en/?liv): A three-minute narrative ride from Kungsträdgården to Akalla where each station represents a stretch of years from 1975 to 2050.
- **Guided Showcase Tour** (landing page button or pause menu): Automatically visits highlights including rush hour, winter snow, Lucia, 1975, Silverpilen, night track work and Kymlinge until you take control.
- **Planned Trips**: Pick any origin and destination across lines and branches to receive live turn-by-turn platform and transfer guidance.
- **On Duty as a Security Guard**: Accept radio dispatches from the pause menu to resolve incidents on platforms up to three stops away.
- **Kymlinge and Silverpilen**: Once per hour, the silver ghost train Silverpilen runs quietly toward Kymlinge, the unfinished station that never opened. Clues from T-Centralen's staff room lead to a locked cabinet at Kymlinge, and a lantern on the platform starts the 1977 night watchman's ghost walk until the stopped clock runs again.
- **Civil Defence Shelter under Rådhuset**: Behind a staff gate lies a subterranean shelter with blast doors, decontamination shower, bunks for 480, command room and filter room.
- **1975 Time Machine**: Travel back to 1975 with green trains, split-flap boards, period posters, historical news and no phones.
- **Discovery Book and Art Walk**: Track hidden encounters and read ${cat.artWalkCount} station art plaques.

## 4. Live Stockholm Systems

- **Live SL trains**: Driven by Trafiklab GTFS Regional realtime and static feeds through the site's Cloudflare Worker relay (never polled directly from browsers). Whenever a line lacks live coverage, the deterministic shared timetable runs seamlessly.
- **Stockholm clock and night break**: Uses real Stockholm local time. Weekday service pauses between 01:00 and 05:00 with dimmed lights, stopped escalators, a humming floor scrubber and night track work. Weekend nights run all night.
- **Weather and warnings**: Real Stockholm weather from Open-Meteo and county warnings from SMHI through the relay drive sky daylight, rain, snow, footprints and passenger umbrellas.
- **Newspapers and disruptions**: Sveriges Radio P4 Stockholm headlines appear on carriage newspapers, and real SL traffic notices and broken escalators reflect in the stations.
- **Calendar and shared events**: Seasonal occasions include advent Christmas trees, Lucia processions on 13 December, graduation students singing in June, crayfish lanterns in August, cinnamon bun bags on 4 October, midsummer wreaths, New Year fireworks, Friday clinking bottle bags, and rare shared network-wide power cuts navigated by phone torches.
- **Other players as ghosts**: Anonymous nearby players appear as faint silhouettes riding the same trains (toggle with \`G\`).
- **Audio**: Procedural Web Audio train motors, tunnel wind, chime and door warning, plus browser Swedish speech synthesis for announcements and CC0/public-domain human foley (sneeze, sigh, clinking bottles). No copyrighted SL voice recordings are hosted or distributed.

## 5. Complete Station Directory (All ${cat.uniqueStations.length} Stations + Kymlinge)

${linesMd}

### Ghost Station: Kymlinge

- **Kymlinge** (${base}en/stations/#kymlinge): Unopened concrete ghost station on Blue Line route 11 between Hallonbergen and Kista (Wikidata: ${WIKIDATA.kymlinge}). Reached aboard Silverpilen (${WIKIDATA.silverpilen}) or via the dark tunnel past the turnback cavern. Features the 1977 night watchman's ghost walk and Silverpilen mystery clues.

## 6. Controls

- **Desktop**: \`W A S D\` or arrow keys to walk, mouse to look, \`Shift\` to run, \`Space\` to jump, \`E\` to interact or climb onto the platform, \`F\` to sit, \`Q\` to punch in the City passage, \`K\` for C20 driver mode, \`L\` for map, \`M\` to mute, \`P\` for retro pixel mode, \`G\` to toggle other players, \`B\` for screensaver, \`H\` for help, \`Esc\` to pause. All keys are rebindable.
- **Touch (Mobile and Tablet)**: Left thumbstick to walk, drag to look, on-screen buttons for run, jump, sit, use and climb.
- **Gamepad**: Left stick walks, right stick looks, A jumps, X uses, B sits, LB runs, Y opens map, Start pauses, triggers operate the cab controller.

## 7. Technical Architecture

- **Stack**: TypeScript, three.js (WebGL), Rapier (\`@dimforge/rapier3d\` WebAssembly physics), Vite, Bun, Cloudflare Workers and Durable Objects.
- **Zero game engine, zero 3D asset files**: Caves, tiled halls, C20/C30 trains, canvas textures and baked vertex lighting are procedurally generated from data.
- **Performance**: Landing page keeps three.js and Rapier completely out of initial load (prefetching at low priority after load), enforces strict gzip budgets (landing JS under 6 kB, landing CSS under 5 kB), streams stations lazily one build step per frame with GPU warmup and eviction, adapts pixel ratio automatically, and passes Lighthouse 100 on Performance, Accessibility and SEO with 0 pa11y errors.

## 8. Frequently Asked Questions (English)

${faqEn}

## 9. Vanliga frågor (Svenska)

${faqSv}

## 10. Data Sources and Credits

- SL via Trafiklab (Transport and Deviations, GTFS Regional / Samtrafiken, CC0 1.0): live trains, departures, disruptions and broken escalators
- Open-Meteo (CC BY 4.0): Stockholm weather
- SMHI: Stockholm County weather warnings
- Sveriges Radio P4 Stockholm: headlines in carriage newspapers
- OpenStreetMap contributors (ODbL): buildings around open-air stations, streets outside exits and inner-city 3D buildings
- Copernicus DEM GLO-30 (European Union / ESA): terrain heights in the 3D network view
- Wikimedia Commons and Freesound (public domain / CC0): sneeze, sigh and bottle clink sound effects
`;
}

function landingMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const faq = FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Under Stockholm | Åk Stockholms tunnelbana i webbläsaren

> Gratis webbläsarspel i förstapersonsvy: gå på perrongerna, åk rulltrapporna och ta tunnelbanan och pendeltåget genom alla ${cat.uniqueStations.length} stationer: blå, röda och gröna linjen, pendeltåget och spökstationen Kymlinge.

- Spela direkt: ${base}
- Engelsk version: ${base}en/
- Alla stationer: ${base}stationer/
- 3D-vy över hela nätet: ${base}?natet
- Ett liv på blå linjen (1975 till 2050): ${base}?liv
- Fullständig AI-referens: ${base}llms-full.txt
- Källkod (MIT): ${SITE_META.repoUrl}

## Om spelet

Under Stockholm är ett gratis webbläsarspel utan konto eller installation. Alla ${cat.uniqueStations.length} ordinarie stationer finns med (${cat.undergroundCount} under jord och ${cat.openCount} utomhus) på blå linjen (10, 11), röda linjen (13, 14), gröna linjen (17, 18, 19) och pendeltåget (40, 41, 43, 48), samt spökstationen Kymlinge.

Tågen (C20 och C30) följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional, med spelets egen gemensamma tidtabell som reserv. Klockan följer Stockholmstid, vädret vid uppgångarna följer det riktiga vädret och gatorna ovanför uppgångarna byggs av OpenStreetMap-data.

## Höjdpunkter

- Kör ett övningståg (C20) från förarhytten med ATC och stopptavla (\`K\`)
- Utforska personalgångarna, skyddsrummet under Rådhuset, Kymlinge och Silverpilen
- Res tillbaka till 1975 med tidsmaskinen och gå konstvandringen (${cat.artWalkCount} stationer)
- Gå i tjänst som ordningsvakt, planera resor mellan valfria stationer eller se hela nätet i 3D

## Vanliga frågor

${faq}

## Skapare och ansvarsfriskrivning

Ett spel från ${SITE_META.publisherLegalName} (${SITE_META.publisherUrl}) av ${SITE_META.authorName} (${SITE_META.authorUrl}). Inte kopplat till SL.
`;
  }
  return `# Under Stockholm | Ride the Stockholm metro in your browser

> Free first-person browser game: walk the platforms, ride the escalators and travel across all ${cat.uniqueStations.length} stations on Stockholm's blue, red and green metro lines and the commuter trains, plus the ghost station Kymlinge.

- Play now: ${base}en/
- Swedish version: ${base}
- All stations directory: ${base}en/stations/
- 3D network view: ${base}en/?natet
- A life on the blue line (1975 to 2050): ${base}en/?liv
- Complete AI reference: ${base}llms-full.txt
- Source code (MIT): ${SITE_META.repoUrl}

## About the game

Under Stockholm is a free browser game with no account and nothing to install. All ${cat.uniqueStations.length} active stations are included (${cat.undergroundCount} underground and ${cat.openCount} open-air) on the blue line (10, 11), red line (13, 14), green line (17, 18, 19) and the commuter trains (40, 41, 43, 48), plus Kymlinge, the station that never opened.

The C20 and C30 trains follow SL's real-time Stockholm departures via Trafiklab GTFS Regional, falling back automatically to a shared timetable whenever live data is unavailable. The clock matches Stockholm time, exit weather matches real Stockholm weather, and streets outside exits are built from OpenStreetMap data.

## Highlights

- Drive a practice C20 train from the cab with ATC braking and stop-board scoring (\`K\`)
- Explore staff corridors, the civil defence shelter under Rådhuset, Kymlinge and Silverpilen
- Travel back to 1975 with the time machine and follow the art walk (${cat.artWalkCount} stations)
- Go on duty as a security guard, plan trips between any two stations, or view the entire 3D network

## Frequently asked questions

${faq}

## Creator and disclaimer

A ${SITE_META.publisherLegalName} (${SITE_META.publisherUrl}) game by ${SITE_META.authorName} (${SITE_META.authorUrl}). Not affiliated with SL.
`;
}

function stationsMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const title = isSv
    ? 'Alla stationer i Stockholms tunnelbana och pendeltåg | Under Stockholm'
    : 'All Stockholm Metro and Commuter Train Stations | Under Stockholm';
  const sections = cat.lines
    .map((line) => {
      const heading = isSv ? line.nameSv : line.nameEn;
      const routeText = line.routes
        .map((r) => (isSv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`))
        .join(' | ');
      const items = line.stations
        .map((s) => {
          const rise = s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null;
          const riders = isSv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`;
          const meta = [
            isSv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
            envLabel(s, lang),
            rise,
            riders,
            s.incline ? (isSv ? 'Snedbanehiss' : 'Inclined lift') : null,
            s.sharedWith.length
              ? (isSv ? `Byte: ${s.sharedWith.map((id) => lineLabel(id, 'sv')).join(', ')}` : `Transfer: ${s.sharedWith.map((id) => lineLabel(id, 'en')).join(', ')}`)
              : null,
            `${isSv ? 'Uppgångar' : 'Exits'}: ${s.exits}`,
          ].filter(Boolean).join(' · ');
          const art = isSv ? s.artSv : s.artEn;
          const artStr = art ? `\n  ${art[0]}: ${art[1]}` : '';
          return `- **${s.name}**: ${meta}${artStr}`;
        })
        .join('\n');
      return `## ${heading}\n\n${routeText}\n\n${items}`;
    })
    .join('\n\n');

  const kymlinge = isSv
    ? `## Spökstationen Kymlinge\n\n- **Kymlinge**: Oöppnad station på blå linjen (linje 11) mellan Hallonbergen och Kista. Hit kommer du med Silverpilen en gång i timmen eller via tunneln från vändspåret.`
    : `## Kymlinge Ghost Station\n\n- **Kymlinge**: Unopened concrete station on the blue line (route 11) between Hallonbergen and Kista. Reached once an hour aboard Silverpilen or via the dark tunnel beyond the turnback.`;

  return `# ${title}

> ${
    isSv
      ? `Komplett översikt över alla ${cat.uniqueStations.length} ordinarie stationer i tunnelbanan och pendeltåget (${cat.metroCount} och ${cat.railCount}, ${cat.undergroundCount} under jord, ${cat.openCount} utomhus) och spökstationen Kymlinge i webbläsarspelet Under Stockholm.`
      : `Complete directory of all ${cat.uniqueStations.length} active metro and commuter train stations (${cat.metroCount} and ${cat.railCount}, ${cat.undergroundCount} underground, ${cat.openCount} open-air) plus the ghost station Kymlinge in the browser game Under Stockholm.`
  }

- ${isSv ? 'Tillbaka till spelet' : 'Back to the game'}: ${base}${isSv ? '' : 'en/'}
- ${isSv ? 'Engelsk stationslista' : 'Swedish station directory'}: ${base}${isSv ? 'en/stations/' : 'stationer/'}

${sections}

${kymlinge}
`;
}

function stationsHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const pageUrl = `${base}${isSv ? 'stationer/' : 'en/stations/'}`;
  const svUrl = `${base}stationer/`;
  const enUrl = `${base}en/stations/`;
  const homeRel = isSv ? '../' : '../';
  const langSwitchHref = isSv ? '../en/stations/' : '../../stationer/';
  const rootPrefix = isSv ? '../' : '../../';
  const manifestHref = isSv ? '../manifest.webmanifest' : '../manifest.webmanifest';
  const mdUrl = `${pageUrl}index.md`;
  const ogImg = `${base}${isSv ? 'og-sv.jpg' : 'og-en.jpg'}`;

  const title = isSv
    ? 'Alla stationer i Stockholms tunnelbana och pendeltåg | Under Stockholm'
    : 'All Stockholm Metro and Commuter Train Stations | Under Stockholm';
  const description = isSv
    ? `Utforska alla ${cat.uniqueStations.length} stationer i Stockholms tunnelbana och pendeltåg plus spökstationen Kymlinge: blå, röda och gröna linjen, pendeltåget, rulltrappsdjup, konst och direktstart i spelet.`
    : `Explore all ${cat.uniqueStations.length} Stockholm metro and commuter train stations plus the ghost station Kymlinge: blue, red and green lines, the commuter trains, depths, art walk notes and direct play links.`;

  const itemListElements = [
    ...cat.uniqueStations.map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'SubwayStation',
        '@id': `${pageUrl}#${s.slug}`,
        name: s.name,
        url: `${pageUrl}#${s.slug}`,
        description: isSv
          ? `${s.lineNameSv} (linje ${s.routes.join(', ')}), ${envLabel(s, 'sv').toLowerCase()}${s.rise !== null ? `, ${s.rise} m rulltrappa` : ''}. Uppgångar: ${s.exits}.`
          : `${s.lineNameEn} (route ${s.routes.join(', ')}), ${envLabel(s, 'en').toLowerCase()}${s.rise !== null ? `, ${s.rise} m escalator` : ''}. Exits: ${s.exits}.`,
        address: { '@type': 'PostalAddress', addressLocality: 'Stockholm', addressCountry: 'SE' },
      },
    })),
    {
      '@type': 'ListItem',
      position: cat.uniqueStations.length + 1,
      item: {
        '@type': 'SubwayStation',
        '@id': `${pageUrl}#kymlinge`,
        name: 'Kymlinge',
        url: `${pageUrl}#kymlinge`,
        sameAs: WIKIDATA.kymlinge,
        description: isSv
          ? 'Spökstationen som aldrig öppnade på blå linjen mellan Hallonbergen och Kista. Besöks av Silverpilen i Under Stockholm.'
          : 'The unopened ghost station on the blue line between Hallonbergen and Kista, visited by Silverpilen in Under Stockholm.',
        address: { '@type': 'PostalAddress', addressLocality: 'Sundbyberg', addressCountry: 'SE' },
      },
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${base}#website`,
        url: base,
        name: SITE_META.name,
        inLanguage: ['sv', 'en'],
        publisher: { '@id': `${base}#publisher` },
      },
      {
        '@type': 'Organization',
        '@id': `${base}#publisher`,
        name: SITE_META.publisherName,
        legalName: SITE_META.publisherLegalName,
        taxID: SITE_META.publisherTaxId,
        address: { '@type': 'PostalAddress', addressLocality: 'Stockholm', addressCountry: 'SE' },
        url: SITE_META.publisherUrl,
        founder: { '@id': `${base}#author` },
      },
      {
        '@type': 'Person',
        '@id': `${base}#author`,
        name: SITE_META.authorName,
        url: SITE_META.authorUrl,
        sameAs: [SITE_META.authorUrl, SITE_META.authorGithub],
        worksFor: { '@id': `${base}#publisher` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_META.name, item: isSv ? base : `${base}en/` },
          { '@type': 'ListItem', position: 2, name: isSv ? 'Alla stationer' : 'All stations', item: pageUrl },
        ],
      },
      {
        '@type': 'CollectionPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: title,
        description,
        inLanguage: lang,
        datePublished: SITE_META.publishedDate,
        dateModified: lastMod,
        isPartOf: { '@id': `${base}#website` },
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
        mainEntity: { '@id': `${pageUrl}#stations` },
        about: [
          { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
          { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${pageUrl}#stations`,
        name: isSv ? 'Stationer i Stockholms tunnelbana och pendeltåg i Under Stockholm' : 'Stockholm Metro and Commuter Train Stations in Under Stockholm',
        numberOfItems: itemListElements.length,
        itemListElement: itemListElements,
      },
    ],
  };

  const seenIds = new Set<string>();
  const renderLine = (line: LineSummary) => {
    const heading = isSv ? line.nameSv : line.nameEn;
    const routesText = line.routes
      .map((r) => (isSv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`))
      .join(' · ');

    const rows = line.stations
      .map((s) => {
        const primary = !seenIds.has(s.slug);
        seenIds.add(s.slug);
        const idAttr = primary ? ` id="${s.slug}"` : '';
        const metaParts = [
          isSv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
          envLabel(s, lang),
          s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
          isSv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
          s.incline ? (isSv ? 'Snedbanehiss' : 'Inclined lift') : null,
          s.sharedWith.length
            ? (isSv ? `Byte till ${s.sharedWith.map((id) => lineLabel(id, 'sv').toLowerCase()).join(', ')}` : `Transfer to ${s.sharedWith.map((id) => lineLabel(id, 'en').toLowerCase()).join(', ')}`)
            : null,
          s.service === 'shelter' ? (isSv ? 'Skyddsrum under stationen' : 'Civil defence shelter below') : null,
          s.passage ? (isSv ? `Gång: ${s.passage}` : `Passage: ${s.passage}`) : null,
        ].filter(Boolean);

        const art = isSv ? s.artSv : s.artEn;
        const artHtml = art
          ? `\n              <p class="st-art"><strong>${escapeHtml(art[0])}:</strong> ${escapeHtml(art[1])}</p>`
          : '';
        const playLink = landingOnly
          ? ''
          : `<a class="st-play" href="${homeRel}?station=${encodeURIComponent(s.name)}">${isSv ? 'Besök i spelet' : 'Visit in game'}</a>`;
        const nameHtml = primary
          ? escapeHtml(s.name)
          : `<a class="st-ref" href="#${s.slug}">${escapeHtml(s.name)}</a>`;

        return `          <li class="st-row"${idAttr}>
            <div class="st-head">
              <h3>${nameHtml}</h3>
              ${playLink}
            </div>
            <p class="st-meta">${escapeHtml(metaParts.join(' · '))}</p>
            <p class="st-exits">${isSv ? 'Uppgångar' : 'Exits'}: ${escapeHtml(s.exits)}</p>${artHtml}
          </li>`;
      })
      .join('\n');

    return `        <section class="line-section line-${line.id}" id="line-${line.id}" aria-labelledby="heading-${line.id}">
          <h2 id="heading-${line.id}">${escapeHtml(heading)} <span class="line-count">(${line.stations.length})</span></h2>
          <p class="line-routes">${escapeHtml(routesText)}</p>
          <ol class="st-list">
${rows}
          </ol>
        </section>`;
  };

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="author" content="${SITE_META.authorName}" />
    <meta name="application-name" content="${SITE_META.name}" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <link rel="alternate" hreflang="sv" href="${escapeHtml(svUrl)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(svUrl)}" />
    <link rel="alternate" type="text/markdown" href="${escapeHtml(mdUrl)}" title="${escapeHtml(title)} (Markdown)" />
    <link rel="alternate" type="text/plain" href="${escapeHtml(`${base}llms.txt`)}" title="LLMs summary" />
    <link rel="author" href="${SITE_META.authorUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE_META.name}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:locale" content="${isSv ? 'sv_SE' : 'en_GB'}" />
    <meta property="og:locale:alternate" content="${isSv ? 'en_GB' : 'sv_SE'}" />
    <meta property="og:image" content="${escapeHtml(ogImg)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(isSv ? 'Under Stockholm: alla stationer i Stockholms tunnelbana och pendeltåg i webbläsaren.' : 'Under Stockholm: every Stockholm metro and commuter train station in your browser.')}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImg)}" />
    <meta name="theme-color" content="#050608" />
    <link rel="icon" href="${rootPrefix}favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${rootPrefix}apple-touch-icon.png" />
    <link rel="manifest" href="${manifestHref}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <style>
      :root { --bg: #050608; --ink: #eef2f8; --muted: #a9b4c4; --rule: rgba(255, 255, 255, 0.14); --blue: #1c63c4; --red: #d7263d; --green: #2e8b57; --amber: #ffb444; --font: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color-scheme: dark; }
      *, *::before, *::after { box-sizing: border-box; }
      html, body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font); line-height: 1.55; -webkit-font-smoothing: antialiased; }
      a { color: var(--ink); text-underline-offset: 3px; text-decoration-color: rgba(238, 242, 248, 0.4); }
      a:hover { text-decoration-color: var(--ink); }
      a:focus-visible { outline: 3px solid var(--amber); outline-offset: 2px; }
      .skip-link { position: absolute; left: -9999px; top: 8px; padding: 8px 14px; background: var(--blue); color: #fff; font-weight: 700; text-decoration: none; border-radius: 6px; }
      .skip-link:focus { left: 12px; z-index: 10; }
      .wrap { width: min(760px, 100%); margin: 0 auto; padding: 28px 18px 64px; }
      .topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--rule); font-size: 0.94rem; }
      .sign { display: inline-block; margin-top: 28px; padding: 0.45em 1.1em; font-size: clamp(1rem, 4.4vw, 1.5rem); font-weight: 600; text-transform: uppercase; background: linear-gradient(180deg, #2449a6, #1b3a8f 55%, #183482); border-bottom: 0.18em solid #f2c200; border-radius: 2px; color: #fff; text-decoration: none; }
      h1 { margin: 20px 0 10px; font-size: clamp(1.5rem, 5vw, 2.15rem); line-height: 1.15; text-wrap: balance; }
      .lead { margin: 0 0 24px; color: var(--muted); font-size: 1.04rem; max-width: 60ch; }
      .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px 20px; margin: 0 0 28px; padding: 14px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
      .stats dt { font-size: 0.85rem; color: var(--muted); }
      .stats dd { margin: 2px 0 0; font-size: 1.15rem; font-weight: 700; }
      .jump { display: flex; flex-wrap: wrap; gap: 10px 20px; margin: 0 0 36px; padding: 0; list-style: none; font-weight: 600; }
      .line-section { margin-top: 40px; }
      .line-section h2 { margin: 0 0 4px; padding-left: 12px; border-left: 4px solid var(--blue); font-size: 1.35rem; }
      .line-red h2 { border-left-color: var(--red); }
      .line-green h2 { border-left-color: var(--green); }
      .line-ghost h2 { border-left-color: var(--muted); }
      .line-count { font-weight: 400; color: var(--muted); font-size: 0.95rem; }
      .line-routes { margin: 0 0 16px; color: var(--muted); font-size: 0.94rem; }
      .st-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
      .st-row { padding: 14px 0; border-bottom: 1px solid var(--rule); }
      .st-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
      .st-head h3 { margin: 0; font-size: 1.05rem; }
      .st-ref { text-decoration: none; }
      .st-ref:hover { text-decoration: underline; }
      .st-play { font-size: 0.9rem; font-weight: 600; white-space: nowrap; }
      .st-meta { margin: 4px 0 0; font-size: 0.92rem; color: var(--muted); }
      .st-exits { margin: 3px 0 0; font-size: 0.88rem; color: var(--muted); }
      .st-art { margin: 8px 0 0; font-size: 0.93rem; color: var(--ink); }
      .foot { margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 0.88rem; }
      .foot p { margin: 6px 0; }
    </style>
  </head>
  <body>
    <a class="skip-link" href="#main-content">${isSv ? 'Hoppa till innehållet' : 'Skip to content'}</a>
    <div class="wrap">
      <header class="topbar">
        <a href="${homeRel}">${isSv ? '← Tillbaka till Under Stockholm' : '← Back to Under Stockholm'}</a>
        <a href="${langSwitchHref}" hreflang="${isSv ? 'en' : 'sv'}" lang="${isSv ? 'en' : 'sv'}">${isSv ? 'English' : 'Svenska'}</a>
      </header>
      <main id="main-content" tabindex="-1">
        <a class="sign" href="${homeRel}" translate="no">Under Stockholm</a>
        <h1>${isSv ? 'Alla stationer i Stockholms tunnelbana och pendeltåg' : 'All Stockholm Metro and Commuter Train Stations'}</h1>
        <p class="lead">${
          isSv
            ? 'Varje station i spelet byggs av data efter verkliga djup, biljetthallar, uppgångar och konst. Här är hela nätet: blå, röda och gröna linjen, pendeltåget och spökstationen Kymlinge.'
            : 'Every station in the game is generated from data after its real depth, ticket halls, exits and art. Here is the whole network: the blue, red and green lines, the commuter trains and the ghost station Kymlinge.'
        }</p>
        <dl class="stats">
          <div><dt>${isSv ? 'Ordinarie stationer' : 'Active stations'}</dt><dd>${cat.uniqueStations.length} + Kymlinge</dd></div>
          <div><dt>${isSv ? 'Under jord / utomhus' : 'Underground / open air'}</dt><dd>${cat.undergroundCount} / ${cat.openCount}</dd></div>
          <div><dt>${isSv ? 'Linjer och delsträckor' : 'Lines and routes'}</dt><dd>${cat.shownLines} / ${cat.routeCount}</dd></div>
          <div><dt>${isSv ? 'Längsta rulltrappan' : 'Deepest escalator'}</dt><dd>Västra skogen (${cat.deepest[0].rise} m)</dd></div>
        </dl>
        <nav aria-label="${isSv ? 'Hoppa till linje' : 'Jump to line'}">
          <ul class="jump">
            <li><a href="#line-blue">${isSv ? 'Blå linjen (10, 11)' : 'Blue line (10, 11)'}</a></li>
            <li><a href="#line-red">${isSv ? 'Röda linjen (13, 14)' : 'Red line (13, 14)'}</a></li>
            <li><a href="#line-green">${isSv ? 'Gröna linjen (17, 18, 19)' : 'Green line (17, 18, 19)'}</a></li>
            <li><a href="#kymlinge">Kymlinge</a></li>
          </ul>
        </nav>
${cat.lines.map(renderLine).join('\n')}
        <section class="line-section line-ghost" id="kymlinge" aria-labelledby="heading-kymlinge">
          <h2 id="heading-kymlinge">${isSv ? 'Spökstationen Kymlinge' : 'Kymlinge Ghost Station'}</h2>
          <p class="line-routes">${isSv ? 'Blå linjen (linje 11), mellan Hallonbergen och Kista' : 'Blue line (route 11), between Hallonbergen and Kista'}</p>
          <p>${
            isSv
              ? 'Stationen byggdes i rå betong på 1970-talet men öppnade aldrig för trafik. I Under Stockholm stannar spöktåget Silverpilen här en gång i timmen, och på perrongen kan du starta nattvaktens spökvandring från 1977 tills den stannade klockan börjar gå igen.'
              : 'Built in raw concrete in the 1970s and never opened to passengers. In Under Stockholm the silver ghost train Silverpilen stops here once an hour, and a lantern on the platform starts the 1977 night watchman’s walk until the stopped clock runs again.'
          }</p>
        </section>
      </main>
      <footer class="foot">
        <p>${
          isSv
            ? `Ett spel från <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a>, av <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Inte kopplat till SL`
            : `A <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a> game by <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Not affiliated with SL`
        }</p>
        <p><a href="${homeRel}">${isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm'}</a> · <a href="${homeRel}?natet">${isSv ? 'Se hela nätet i 3D' : 'See the whole network in 3D'}</a> · <a href="${SITE_META.repoUrl}">${isSv ? 'Koden på GitHub' : 'Code on GitHub'}</a></p>
      </footer>
    </div>
  </body>
</html>
`;
}

function enManifest(): string {
  return JSON.stringify(
    {
      id: './',
      name: 'Under Stockholm',
      short_name: 'Under Sthlm',
      description: 'Walk the platforms and ride the trains of a stylized Stockholm metro in your browser.',
      lang: 'en',
      dir: 'ltr',
      start_url: './',
      scope: '../',
      display: 'fullscreen',
      display_override: ['fullscreen', 'standalone'],
      orientation: 'any',
      background_color: '#050608',
      theme_color: '#050608',
      categories: ['games', 'entertainment', 'travel'],
      icons: [
        { src: '../favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: '../icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '../icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '../icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  ) + '\n';
}

export interface GeneratedFile {
  type: string;
  body: () => string;
}

/** Builds all SEO, AI discovery, Markdown mirror, manifest and static station guide assets for Vite. */
export function seoFiles(options: { base: () => string; lastMod: string; landingOnly: boolean }): Record<string, GeneratedFile> {
  const { base, lastMod, landingOnly } = options;
  return {
    'robots.txt': { type: 'text/plain; charset=utf-8', body: () => robotsTxt(base()) },
    '.well-known/security.txt': { type: 'text/plain; charset=utf-8', body: () => securityTxt(base()) },
    'sitemap.xml': { type: 'application/xml; charset=utf-8', body: () => sitemapXml(base(), lastMod) },
    'llms.txt': { type: 'text/plain; charset=utf-8', body: () => llmsTxt(base()) },
    'llms-full.txt': { type: 'text/plain; charset=utf-8', body: () => llmsFullTxt(base(), lastMod) },
    'index.md': { type: 'text/markdown; charset=utf-8', body: () => landingMarkdown(base(), 'sv') },
    'en/index.md': { type: 'text/markdown; charset=utf-8', body: () => landingMarkdown(base(), 'en') },
    'stationer/index.md': { type: 'text/markdown; charset=utf-8', body: () => stationsMarkdown(base(), 'sv') },
    'en/stations/index.md': { type: 'text/markdown; charset=utf-8', body: () => stationsMarkdown(base(), 'en') },
    'stationer/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'sv', lastMod, landingOnly) },
    'en/stations/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'en', lastMod, landingOnly) },
    'en/manifest.webmanifest': { type: 'application/manifest+json; charset=utf-8', body: () => enManifest() },
  };
}
