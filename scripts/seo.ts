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
  commuterRail: 'https://www.wikidata.org/wiki/Q211653',
  stockholm: 'https://www.wikidata.org/wiki/Q1754',
  blueLine: 'https://www.wikidata.org/wiki/Q1141743',
  redLine: 'https://www.wikidata.org/wiki/Q1141753',
  greenLine: 'https://www.wikidata.org/wiki/Q1782298',
  tCentralen: 'https://www.wikidata.org/wiki/Q1063602',
  kymlinge: 'https://www.wikidata.org/wiki/Q1748454',
  silverpilen: 'https://www.wikidata.org/wiki/Q3505673',
  c20: 'https://www.wikidata.org/wiki/Q1045156',
  c30: 'https://www.wikidata.org/wiki/Q98382436',
  x60: 'https://www.wikidata.org/wiki/Q432773',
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
  gnesta: 'Commuter trains',
};
const LINE_SV: Record<LineId, string> = { blue: 'Blå linjen', red: 'Röda linjen', green: 'Gröna linjen', commuter: 'Pendeltåg', gnesta: 'Pendeltåg' };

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
    {
      sv: 'kymlinge/',
      en: 'en/kymlinge/',
      svTitle: 'Kymlinge och Silverpilen | Spökstationen i Under Stockholm',
      svCaption: 'Utforska spökstationen Kymlinge och möt Silverpilen i webbläsarspelet Under Stockholm.',
      enTitle: 'Kymlinge and Silverpilen | The Ghost Station in Under Stockholm',
      enCaption: 'Explore Stockholm\'s unopened ghost station Kymlinge and ride Silverpilen in Under Stockholm.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: 'Kymlinge och Silverpilen i Under Stockholm', en: 'Kymlinge and Silverpilen in Under Stockholm' },
          caption: {
            sv: 'Blå linjen i spelet Under Stockholm, där spöktåget Silverpilen rullar mot den oöppnade stationen Kymlinge.',
            en: 'The blue line in Under Stockholm, where the silver ghost train Silverpilen runs toward the unopened station Kymlinge.',
          },
        },
      ],
    },
    {
      sv: 'natet/',
      en: 'en/network/',
      svTitle: 'Stockholms tunnelbana i 3D i realtid | Under Stockholm',
      svCaption: 'Interaktiv 3D-karta över hela Stockholms tunnelbana och pendeltåg på verkligt djup med SL:s tåg i realtid.',
      enTitle: 'Stockholm Metro 3D Live Map | Under Stockholm',
      enCaption: 'Interactive 3D map of Stockholm\'s metro and commuter trains at real depths with live SL trains.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: '3D-karta över Stockholms tunnelbana och pendeltåg i Under Stockholm', en: '3D live map of Stockholm metro and commuter trains in Under Stockholm' },
          caption: {
            sv: 'Hela Stockholms spårnät i 3D med realtidståg från Trafiklab och direktdyk ner till valfri perrong.',
            en: 'Stockholm\'s entire rail network in 3D with live Trafiklab trains and one-click diving onto any platform.',
          },
        },
      ],
    },
    {
      sv: 'forarlage/',
      en: 'en/driver-mode/',
      svTitle: 'Kör C20 i Stockholms tunnelbana | Förarläge i Under Stockholm',
      svCaption: 'Kör ett C20-övningståg från förarhytten i Stockholms tunnelbana med ATC-bromskurva och poäng vid stopptavlan.',
      enTitle: 'Drive a Stockholm Metro C20 Train | Under Stockholm',
      enCaption: 'Drive a practice Stockholm metro C20 train from the cab with ATC braking and stop-board scoring.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: 'Förarläge i C20-hytt i Under Stockholm', en: 'C20 cab driver mode in Under Stockholm' },
          caption: {
            sv: 'Styr ett C20-tunnelbanetåg i webbläsaren med körkontroll, ATC-kurva, dörrar och stopptavlepoäng.',
            en: 'Drive a C20 metro train in the browser with master controller, ATC curve, doors and stop-board scoring.',
          },
        },
      ],
    },
    {
      sv: 'konst/',
      en: 'en/art-walk/',
      svTitle: 'Konst i Stockholms tunnelbana | Konstvandring i Under Stockholm',
      svCaption: 'Konstvandring genom 20 stationer på blå linjen i Stockholms tunnelbana i Under Stockholm.',
      enTitle: 'Stockholm Metro Art Walk | 20 Stations in Under Stockholm',
      enCaption: 'Guided 3D art walk across all 20 blue-line stations of the Stockholm metro in Under Stockholm.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: 'Konstvandring i Stockholms tunnelbana i Under Stockholm', en: 'Stockholm metro art walk in Under Stockholm' },
          caption: {
            sv: 'Blå rankor på T-Centralen och konstplaketter på alla 20 stationer längs blå linjen.',
            en: 'Blue vines at T-Centralen and guided art plaques across all 20 blue-line stations.',
          },
        },
      ],
    },
    {
      sv: 'pendeltag/',
      en: 'en/commuter-trains/',
      svTitle: 'Stockholms pendeltåg i 3D | 54 stationer i Under Stockholm',
      svCaption: 'Alla 54 pendeltågsstationer på linje 40, 41, 43 och 48 med X60-tåg i realtid i Under Stockholm.',
      enTitle: 'Stockholm Commuter Trains (Pendeltåg) | Under Stockholm',
      enCaption: 'All 54 Stockholm commuter rail stations on routes 40, 41, 43 and 48 with live X60 trains in Under Stockholm.',
      images: [
        {
          file: 'og.jpg',
          title: { sv: 'Stockholms pendeltåg och X60 i Under Stockholm', en: 'Stockholm commuter trains and X60 in Under Stockholm' },
          caption: {
            sv: 'Pendeltågets 54 stationer från Uppsala, Märsta och Bålsta till Södertälje, Gnesta och Nynäshamn.',
            en: 'All 54 commuter rail stations from Uppsala, Märsta and Bålsta to Södertälje, Gnesta and Nynäshamn.',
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

> A free, open-source first-person browser game set in a stylized Stockholm metro and commuter rail: the 3 metro lines (blue, red, green) with 7 routes (10, 11, 13, 14, 17, 18, 19) and the commuter trains' routes 40, 41, 43 and 48, ${cat.uniqueStations.length} active stations (${cat.metroCount} metro, ${cat.railCount} commuter rail) plus the unopened ghost station Kymlinge, live SL trains from Trafiklab GTFS Regional, real Stockholm weather and time, C20, C30 and X60 rolling stock, a C20 cab driver mode, a 3D network view and a 1975 time machine. Built by ${SITE_META.authorName} (${SITE_META.publisherLegalName}, Stockholm) with TypeScript, three.js and Rapier WebAssembly, with no game engine. Independent fan project, not affiliated with SL or Region Stockholm.

## Quick Facts

- Official URL: ${base}
- Languages: Swedish (default, world and announcements always Swedish) and English (menus, captions, help, discovery book)
- Price and access: Free, no account, no download, runs in desktop and mobile browsers (WebGL + WebAssembly), installable as a PWA
- Network scale: ${cat.uniqueStations.length} active stations (${cat.metroCount} metro, ${cat.railCount} commuter rail; ${cat.undergroundCount} underground, ${cat.openCount} open-air) plus Kymlinge; ${cat.shownLines} lines and ${cat.routeCount} routes (metro 10, 11, 13, 14, 17, 18, 19; commuter rail 40, 41, 43, 48); ${cat.inclineCount} stations with inclined lifts (snedbanehissar)
- Rolling stock: SL C20 and C30 metro trains, SL X60 commuter trains under overhead line, and the Silverpilen ghost train
- Live Stockholm data: Real-time SL departures via Trafiklab GTFS Regional, real Stockholm clock and weeknight break (01:00 to 05:00), Open-Meteo weather, SMHI warnings, Sveriges Radio P4 Stockholm headlines, OpenStreetMap streets and buildings, Copernicus DEM terrain
- Notable experiences: Drive a C20 train from the cab (ATC braking curve and stop-board scoring), explore Kymlinge and meet Silverpilen, visit the civil defence shelter under Rådhuset, travel to 1975, take the guided art walk (${cat.artWalkCount} plaques), go on duty as a security guard, or view the entire 3D network from above

## Pages

- [Under Stockholm (English)](${base}en/): English landing page with live line map, FAQ and instant launch into the browser game
- [Under Stockholm (Svenska)](${base}): Swedish landing page with live line map, FAQ and instant launch into the browser game
- [All Stockholm Metro and Commuter Train Stations (English)](${base}en/stations/): Complete directory of all ${cat.uniqueStations.length} stations and Kymlinge with lines, routes, depths, boardings, art walk notes and direct platform launch links
- [Alla stationer i Stockholms tunnelbana och pendeltåg (Svenska)](${base}stationer/): Complete Swedish station directory with depths, exits, art notes and direct launch links
- [Kymlinge and Silverpilen (English)](${base}en/kymlinge/): Guide to Stockholm's unopened ghost station Kymlinge, Silverpilen's hourly run, the 1977 night watchman's walk and how to visit in the game
- [Kymlinge och Silverpilen (Svenska)](${base}kymlinge/): Swedish guide to the unopened ghost station Kymlinge, Silverpilen and the 1977 night watchman's walk in Under Stockholm
- [Stockholm Metro 3D Live Map (English)](${base}en/network/): Guide to the interactive 3D subterranean map with live SL trains, Copernicus terrain, OpenStreetMap buildings, schematic morph and printable day posters
- [Stockholms tunnelbana i 3D i realtid (Svenska)](${base}natet/): Swedish guide to the 3D live map of Stockholm's metro and commuter trains at real depths
- [Drive a Stockholm Metro C20 Train (English)](${base}en/driver-mode/): Guide to C20 cab driver mode with master controller (-5 to +4), 80 km/h top speed, ATC braking curve and stop-board scoring
- [Kör C20 i Stockholms tunnelbana (Svenska)](${base}forarlage/): Swedish guide to driving a C20 practice train from the cab in Under Stockholm
- [Stockholm Metro Art Walk (English)](${base}en/art-walk/): Guided art walk catalogue covering all ${cat.artWalkCount} blue-line station art plaques with direct play links
- [Konst i Stockholms tunnelbana (Svenska)](${base}konst/): Swedish art walk guide covering all ${cat.artWalkCount} blue-line station art plaques
- [Stockholm Commuter Trains (English)](${base}en/commuter-trains/): Complete guide to all ${cat.railCount} pendeltåg stations on routes 40, 41, 43 and 48, X60 trains and Citybanan
- [Stockholms pendeltåg i 3D (Svenska)](${base}pendeltag/): Swedish guide to all ${cat.railCount} pendeltåg stations, X60 trains and Citybanan in Under Stockholm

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
- [Kymlinge Guide Markdown (English)](${base}en/kymlinge/index.md): Clean Markdown guide to Kymlinge and Silverpilen
- [Kymlinge Guide Markdown (Swedish)](${base}kymlinge/index.md): Clean Swedish Markdown guide to Kymlinge and Silverpilen
- [3D Live Map Markdown (English)](${base}en/network/index.md): Clean Markdown guide to the 3D live Stockholm transit map
- [3D Live Map Markdown (Swedish)](${base}natet/index.md): Clean Swedish Markdown guide to the 3D live Stockholm transit map
- [C20 Driver Mode Markdown (English)](${base}en/driver-mode/index.md): Clean Markdown guide to C20 cab driver mode
- [C20 Driver Mode Markdown (Swedish)](${base}forarlage/index.md): Clean Swedish Markdown guide to C20 cab driver mode
- [Stockholm Metro Art Walk Markdown (English)](${base}en/art-walk/index.md): Clean Markdown guide to the ${cat.artWalkCount}-station art walk
- [Stockholm Metro Art Walk Markdown (Swedish)](${base}konst/index.md): Clean Swedish Markdown guide to the ${cat.artWalkCount}-station art walk
- [Stockholm Commuter Trains Markdown (English)](${base}en/commuter-trains/index.md): Clean Markdown guide to all ${cat.railCount} pendeltåg stations and X60 trains
- [Stockholm Commuter Trains Markdown (Swedish)](${base}pendeltag/index.md): Clean Swedish Markdown guide to all ${cat.railCount} pendeltåg stations and X60 trains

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

Under Stockholm is a free, open-source first-person 3D browser game set in a stylized Stockholm metro (Stockholms tunnelbana) and commuter rail (Stockholms pendeltåg). Players walk down into blasted-rock caves, tiled 1950s stations and Citybanan's platform-screen halls, ride escalators and inclined lifts (snedbanehissar), board C20, C30 and X60 trains, step out onto real Stockholm streets generated from OpenStreetMap, or view the entire rail network in 3D beneath Stockholm's real terrain.

Every player shares the same Stockholm clock and live train traffic. No account or installation is required: the game runs in modern desktop, mobile and tablet browsers using WebGL and WebAssembly, and can be added to a phone home screen as a fullscreen web app.

## 2. Key Verified Numbers

- Active stations: ${cat.uniqueStations.length} (${cat.metroCount} metro, ${cat.railCount} commuter rail; Farsta strand is served by both; ${cat.undergroundCount} underground, ${cat.openCount} open-air)
- Ghost station: 1 (Kymlinge, on Blue Line route 11 between Hallonbergen and Kista; guide: ${base}en/kymlinge/)
- Lines: ${cat.shownLines} (Blue, Red and Green metro lines plus Commuter trains)
- Routes: ${cat.routeCount} (Metro: 10, 11, 13, 14, 17, 18, 19; Commuter rail: 40, 41, 43, 48)
- Rolling stock: SL C20 and C30 (metro), SL X60 (commuter rail under overhead line), Silverpilen (ghost train)
- Deepest underground escalators: ${cat.deepest.map((s) => `${s.name} (${s.rise} m)`).join(', ')}
- Stations with inclined lifts (snedbanehissar): ${cat.inclineCount}
- Guided art walk plaques: ${cat.artWalkCount} stations (Swedish wall plaques and voice, Swedish or English captions)
- Major interchanges: T-Centralen (Blue, Red, Green; Red and Green stacked on two levels, Blue connected via Blå gången, walkway to Stockholm City commuter rail), Odenplan (Green line walkway to commuter rail), Fridhemsplan (Blue, Green via tiled passage), Gamla stan (Red, Green cross-platform over Riddarfjärden), Slussen (Red, Green cross-platform), Farsta strand (Green line and commuter rail)

## 3. Modes and Experiences

- **First-person metro exploration** (${base} / ${base}en/): Walk platforms, ride escalators, buy coffee and buns at ticket hall kiosks, collect and return lost property at ticket booths, tap an SL card at gates (inspectors board trains and issue 1,850 kr fines without a valid ticket), listen to the Kungsträdgården saxophonist and T-Centralen accordion busker, walk through rush-hour crowds in the City passage, and exit onto OpenStreetMap Stockholm streets.
- **Direct station jump** (${base}?station=T-Centralen or ${base}en/?station=Stadion): Opens the game directly on the named station's platform.
- **C20 Driver Mode** (${base}en/driver-mode/ | press \`K\` or select from the pause menu): Drive a practice C20 train from the cab with master controller (-5 to +4), 80 km/h top speed, ATC braking curve, platform doors, and accuracy scoring at each station's stop board.
- **See the Whole Network** (${base}en/network/ | ${base}?natet): Interactive 3D cutaway of Stockholm's terrain (Copernicus DEM) and buildings (OpenStreetMap) showing every metro and commuter rail tube at its real depth, live trains as points of light, a schematic-to-geography morph slider, time scrubbing, one-click platform diving, and printable long-exposure day posters.
- **A Life on the Blue Line** (${base}?liv / ${base}en/?liv): A three-minute narrative ride from Kungsträdgården to Akalla where each station represents a stretch of years from 1975 to 2050.
- **Guided Showcase Tour** (landing page button or pause menu): Automatically visits highlights including rush hour, winter snow, Lucia, 1975, Silverpilen, night track work and Kymlinge until you take control.
- **Planned Trips**: Pick any origin and destination across lines and branches to receive live turn-by-turn platform and transfer guidance.
- **On Duty as a Security Guard**: Accept radio dispatches from the pause menu to resolve incidents on platforms up to three stops away.
- **Kymlinge and Silverpilen**: Once per hour, the silver ghost train Silverpilen runs quietly toward Kymlinge, the unfinished station that never opened. Clues from T-Centralen's staff room lead to a locked cabinet at Kymlinge, and a lantern on the platform starts the 1977 night watchman's ghost walk until the stopped clock runs again.
- **Civil Defence Shelter under Rådhuset**: Behind a staff gate lies a subterranean shelter with blast doors, decontamination shower, bunks for 480, command room and filter room.
- **1975 Time Machine**: Travel back to 1975 with green trains, split-flap boards, period posters, historical news and no phones.
- **Discovery Book and Art Walk** (${base}en/art-walk/): Track hidden encounters and read ${cat.artWalkCount} station art plaques.
- **Stockholm Commuter Rail (Pendeltåg)** (${base}en/commuter-trains/): All ${cat.railCount} stations on routes 40, 41, 43 and 48 with X60 trains under the overhead line and Citybanan's underground platform-screen halls.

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

- **Kymlinge** (${base}en/kymlinge/ | ${base}en/stations/#kymlinge): Unopened concrete ghost station on Blue Line route 11 between Hallonbergen and Kista (Wikidata: ${WIKIDATA.kymlinge}). Reached aboard Silverpilen (${WIKIDATA.silverpilen}) or via the dark tunnel past the turnback cavern. Features the 1977 night watchman's ghost walk and Silverpilen mystery clues.

## 6. Controls

- **Desktop**: \`W A S D\` or arrow keys to walk, mouse to look, \`Shift\` to run, \`Space\` to jump, \`E\` to interact or climb onto the platform, \`F\` to sit, \`Q\` to punch in the City passage, \`K\` for C20 driver mode, \`L\` for map, \`M\` to mute, \`P\` for retro pixel mode, \`G\` to toggle other players, \`B\` for screensaver, \`H\` for help, \`Esc\` to pause. All keys are rebindable.
- **Touch (Mobile and Tablet)**: Left thumbstick to walk, drag to look, on-screen buttons for run, jump, sit, use and climb.
- **Gamepad**: Left stick walks, right stick looks, A jumps, X uses, B sits, LB runs, Y opens map, Start pauses, triggers operate the cab controller.

## 7. Technical Architecture

- **Stack**: TypeScript, three.js (WebGL), Rapier (\`@dimforge/rapier3d\` WebAssembly physics), Vite, Bun, Cloudflare Workers and Durable Objects.
- **Zero game engine, zero 3D asset files**: Caves, tiled halls, C20/C30/X60 trains, canvas textures and baked vertex lighting are procedurally generated from data.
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
- Pendeltåg (54 stationer): ${base}pendeltag/
- Konstvandring (${cat.artWalkCount} stationer): ${base}konst/
- 3D-karta i realtid (guide): ${base}natet/
- Förarläge i C20-hytt (guide): ${base}forarlage/
- Kymlinge och Silverpilen: ${base}kymlinge/
- Öppna 3D-vyn direkt: ${base}?natet
- Ett liv på blå linjen (1975 till 2050): ${base}?liv
- Fullständig AI-referens: ${base}llms-full.txt
- Källkod (MIT): ${SITE_META.repoUrl}

## Om spelet

Under Stockholm är ett gratis webbläsarspel utan konto eller installation. Alla ${cat.uniqueStations.length} ordinarie stationer finns med (${cat.metroCount} tunnelbana och ${cat.railCount} pendeltåg, varav ${cat.undergroundCount} under jord och ${cat.openCount} utomhus) på blå linjen (10, 11), röda linjen (13, 14), gröna linjen (17, 18, 19) och pendeltåget (40, 41, 43, 48), samt spökstationen Kymlinge.

Tågen (C20, C30 och X60) följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional, med spelets egen gemensamma tidtabell som reserv. Klockan följer Stockholmstid, vädret vid uppgångarna följer det riktiga vädret och gatorna ovanför uppgångarna byggs av OpenStreetMap-data.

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
- Commuter trains (54 stations): ${base}en/commuter-trains/
- Art walk (${cat.artWalkCount} stations): ${base}en/art-walk/
- 3D live map guide: ${base}en/network/
- C20 cab driver mode guide: ${base}en/driver-mode/
- Kymlinge and Silverpilen guide: ${base}en/kymlinge/
- Open 3D network view directly: ${base}en/?natet
- A life on the blue line (1975 to 2050): ${base}en/?liv
- Complete AI reference: ${base}llms-full.txt
- Source code (MIT): ${SITE_META.repoUrl}

## About the game

Under Stockholm is a free browser game with no account and nothing to install. All ${cat.uniqueStations.length} active stations are included (${cat.metroCount} metro and ${cat.railCount} commuter rail; ${cat.undergroundCount} underground and ${cat.openCount} open-air) on the blue line (10, 11), red line (13, 14), green line (17, 18, 19) and the commuter trains (40, 41, 43, 48), plus Kymlinge, the station that never opened.

The C20, C30 and X60 trains follow SL's real-time Stockholm departures via Trafiklab GTFS Regional, falling back automatically to a shared timetable whenever live data is unavailable. The clock matches Stockholm time, exit weather matches real Stockholm weather, and streets outside exits are built from OpenStreetMap data.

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
    ? `## Spökstationen Kymlinge\n\n- **Kymlinge** (${base}kymlinge/): Oöppnad station på blå linjen (linje 11) mellan Hallonbergen och Kista. Hit kommer du med Silverpilen en gång i timmen eller via tunneln från vändspåret.`
    : `## Kymlinge Ghost Station\n\n- **Kymlinge** (${base}en/kymlinge/): Unopened concrete station on the blue line (route 11) between Hallonbergen and Kista. Reached once an hour aboard Silverpilen or via the dark tunnel beyond the turnback.`;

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

  const isRail = (id: LineId) => id === 'commuter' || id === 'gnesta';
  const stationSchemaType = (s: StationSummary): string | string[] => {
    const rail = isRail(s.lineId) || s.sharedWith.some(isRail);
    const metro = !isRail(s.lineId) || s.sharedWith.some((id) => !isRail(id));
    if (rail && metro) return ['SubwayStation', 'TrainStation'];
    return rail ? 'TrainStation' : 'SubwayStation';
  };

  const itemListElements = [
    ...cat.uniqueStations.map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': stationSchemaType(s),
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
          { '@type': 'Thing', name: isSv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail },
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
    <meta name="twitter:image:alt" content="${escapeHtml(isSv ? 'Under Stockholm: alla stationer i Stockholms tunnelbana och pendeltåg i webbläsaren.' : 'Under Stockholm: every Stockholm metro and commuter train station in your browser.')}" />
    <meta name="theme-color" content="#050608" />
    <link rel="icon" href="${rootPrefix}favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${rootPrefix}apple-touch-icon.png" />
    <link rel="manifest" href="${manifestHref}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <style>
      :root { --bg: #050608; --ink: #eef2f8; --muted: #a9b4c4; --rule: rgba(255, 255, 255, 0.14); --blue: #1c63c4; --red: #d7263d; --green: #2e8b57; --commuter: #f266a6; --amber: #ffb444; --font: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color-scheme: dark; }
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
      .line-commuter h2, .line-gnesta h2 { border-left-color: var(--commuter); }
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
${cat.lines
  .map((line) => {
    const label = isSv ? line.nameSv : line.nameEn;
    const nums = line.routes.map((r) => r.number).join(', ');
    return `            <li><a href="#line-${line.id}">${escapeHtml(`${label} (${nums})`)}</a></li>`;
  })
  .join('\n')}
            <li><a href="#kymlinge">Kymlinge</a></li>
          </ul>
        </nav>
${cat.lines.map(renderLine).join('\n')}
        <section class="line-section line-ghost" id="kymlinge" aria-labelledby="heading-kymlinge">
          <h2 id="heading-kymlinge">${isSv ? 'Spökstationen Kymlinge' : 'Kymlinge Ghost Station'}</h2>
          <p class="line-routes">${isSv ? 'Blå linjen (linje 11), mellan Hallonbergen och Kista' : 'Blue line (route 11), between Hallonbergen and Kista'}</p>
          <p>${
            isSv
              ? 'Stationen byggdes i rå betong på 1970-talet men öppnade aldrig för trafik. I Under Stockholm stannar spöktåget Silverpilen här en gång i timmen, och på perrongen kan du starta nattvaktens spökvandring från 1977 tills den stannade klockan börjar gå igen. <a href="../kymlinge/">Läs hela guiden till Kymlinge och Silverpilen</a>.'
              : 'Built in raw concrete in the 1970s and never opened to passengers. In Under Stockholm the silver ghost train Silverpilen stops here once an hour, and a lantern on the platform starts the 1977 night watchman’s walk until the stopped clock runs again. <a href="../kymlinge/">Read the full guide to Kymlinge and Silverpilen</a>.'
          }</p>
        </section>
      </main>
      <footer class="foot">
        <p>${
          isSv
            ? `Ett spel från <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a>, av <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Inte kopplat till SL`
            : `A <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a> game by <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Not affiliated with SL`
        }</p>
        <p><a href="${homeRel}">${isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm'}</a> · <a href="${isSv ? '../pendeltag/' : '../commuter-trains/'}">${isSv ? 'Pendeltåg' : 'Commuter trains'}</a> · <a href="${isSv ? '../konst/' : '../art-walk/'}">${isSv ? 'Konstvandring' : 'Art walk'}</a> · <a href="${isSv ? '../natet/' : '../network/'}">${isSv ? '3D-karta' : '3D map'}</a> · <a href="${isSv ? '../forarlage/' : '../driver-mode/'}">${isSv ? 'Förarläge' : 'Driver mode'}</a> · <a href="../kymlinge/">Kymlinge</a> · <a href="${SITE_META.repoUrl}">${isSv ? 'GitHub' : 'GitHub'}</a></p>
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

/** Canonical FAQ entries for the dedicated Kymlinge and Silverpilen guide pages, mirrored in HTML, JSON-LD and Markdown. */
export const KYMLINGE_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Var ligger spökstationen Kymlinge och varför öppnade den aldrig?',
      a: 'Kymlinge ligger på blå linjen (linje 11) mellan Hallonbergen och Kista i Sundbyberg. Stationen göts i rå betong på 1970-talet för en planerad stadsdel som aldrig byggdes, så tågen har alltid passerat rakt förbi.',
    },
    {
      q: 'Hur kommer man till Kymlinge i Under Stockholm?',
      a: 'Kliv ombord på Silverpilen, som rullar ljudlöst västerut på blå linjen mot Akalla en gång i timmen och stannar vid Kymlinge i 32 sekunder, eller följ tunneln till fots förbi vändspåret.',
    },
    {
      q: 'Vad händer om man stannar kvar på Silverpilen och vad är spökvandringen?',
      a: 'Stannar du kvar på Silverpilen när tåget lämnar Kymlinge vaknar du på Kungsträdgården klockan 05.00. På perrongen vid Kymlinge står dessutom en lykta vid den stannade klockan (03.47) som startar nattvaktens fem stopp från 1977 tills klockan börjar gå igen.',
    },
  ],
  en: [
    {
      q: 'Where is the Kymlinge ghost station and why did it never open?',
      a: 'Kymlinge sits on Stockholm’s blue metro line (route 11) between Hallonbergen and Kista in Sundbyberg. Built in raw concrete in the 1970s for a planned district that was never constructed, trains have always passed straight through.',
    },
    {
      q: 'How do you reach Kymlinge in Under Stockholm?',
      a: 'Board Silverpilen, the silver ghost train that glides silently west on blue line route 11 once an hour and stops at Kymlinge for 32 seconds, or walk through the dark tunnel past the turnback cavern.',
    },
    {
      q: 'What happens if you stay aboard Silverpilen and what is the ghost walk?',
      a: 'Staying on Silverpilen past Kymlinge wakes you at Kungsträdgården at 05:00. On Kymlinge’s platform, a lantern by the clock stopped at 03.47 starts the 1977 night watchman’s five-stop walk until the clock runs again.',
    },
  ],
};

function kymlingeMarkdown(base: string, lang: Lang): string {
  const isSv = lang === 'sv';
  const faq = KYMLINGE_FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Kymlinge och Silverpilen | Spökstationen i Under Stockholm

> Kymlinge är Stockholms oöppnade spökstation på blå linjen (linje 11) mellan Hallonbergen och Kista. I webbläsarspelet Under Stockholm kan du utforska stationen i 3D, åka med spöktåget Silverpilen en gång i timmen och gå nattvaktens spökvandring från 1977, helt gratis utan konto eller nedladdning.

- Spela från Hallonbergen (nära Kymlinge): ${base}?station=Hallonbergen
- Börja ledtrådarna på T-Centralen: ${base}?station=T-Centralen
- Alla stationer i spelet: ${base}stationer/
- Engelsk version: ${base}en/kymlinge/

## Så fungerar Silverpilen i spelet

En gång i timmen rullar Silverpilen tyst västerut på spår 1 längs Akallagrenen (linje 11). Tåget stannar 16 sekunder vid en ordinarie station före Kymlinge, fortsätter in i den mörka betongstationen och står där i 32 sekunder innan det bleknar bort mot Kista. Sitter du kvar ombord vaknar du på Kungsträdgården klockan fem på morgonen.

## Spökvandringen från 1977 och ledtrådarna

På perrongen i Kymlinge står en lykta på en låda bredvid klockan som har stannat på 03.47. Tänder du lyktan visar sig nattvakten från 1977 på fem platser längs perrongen. När du följer hans runda till slutet och säger att han kan gå hem börjar klockan visa rätt tid igen. I personalrummet på T-Centralen finns dessutom ledtrådar som leder till ett låst skåp i Kymlinge och berättelsen om Silverpilen.

## Vanliga frågor om Kymlinge och Silverpilen

${faq}
`;
  }
  return `# Kymlinge and Silverpilen | The Ghost Station in Under Stockholm

> Kymlinge is Stockholm's unopened ghost station on the blue metro line (route 11) between Hallonbergen and Kista. In the free 3D browser game Under Stockholm you can explore the raw concrete platform, board the silver ghost train Silverpilen once an hour and walk the 1977 night watchman's round with no account or download.

- Start at Hallonbergen (next to Kymlinge): ${base}en/?station=Hallonbergen
- Start the clues at T-Centralen: ${base}en/?station=T-Centralen
- All stations directory: ${base}en/stations/
- Swedish version: ${base}kymlinge/

## How Silverpilen runs in the game

Once every hour, Silverpilen glides silently west on track 1 along the Akalla branch (route 11). It dwells for 16 seconds at one active station before Kymlinge, continues into the unfinished concrete platform for 32 seconds and fades into the tunnel toward Kista. Stay aboard past Kymlinge and you wake up at Kungsträdgården at 05:00.

## The 1977 ghost walk and Silverpilen clues

On Kymlinge's platform, a lantern rests on a crate beside a clock frozen at 03.47. Lighting it reveals the 1977 night watchman at five stops along his round. Follow him to the final stop and tell him he can go home, and the stopped clock starts keeping Stockholm time again. Clues in T-Centralen's staff room also lead to a locked cabinet at Kymlinge with the story of Silverpilen.

## Frequently asked questions

${faq}
`;
}

/** Canonical FAQ entries for the 3D live map guide pages (/natet/ and /en/network/). */
export const NETWORK_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Visar 3D-kartan SL:s riktiga tåg i realtid?',
      a: 'Ja. Som standard drivs tågpunkterna på tunnelbanans tre linjer och pendeltåget av SL:s verkliga avgångar via Trafiklab GTFS Regional. Om du drar i tidskontrollen eller om ett realtidsflöde saknas tar spelets egen gemensamma tidtabell över automatiskt.',
    },
    {
      q: 'Vad är skillnaden mot en vanlig 2D-karta över Stockholms tunnelbana?',
      a: 'Varje linje ligger som ett lysande rör på sitt verkliga djup under Stockholms terräng från Copernicus DEM och byggnader från OpenStreetMap. Med ett reglage kan du morfa steglöst mellan riktig geografi och den schematiska SL-kartan, och slå av eller på genomskärningen i marken.',
    },
    {
      q: 'Hur hoppar man ner på en station eller sparar en långtidsexponering?',
      a: 'Klicka på vilken station som helst i 3D-vyn för att dyka direkt ner på perrongen i förstapersonsspelet. Med Dagens exponering kan du rita hela dygnets tågrörelser som en utskriftsklar bild i A2-upplösning för valfritt datum.',
    },
  ],
  en: [
    {
      q: 'Does the 3D map show real-time SL trains?',
      a: 'Yes. By default the glowing train points across the three metro lines and the commuter trains follow live Stockholm departures via Trafiklab GTFS Regional. Whenever you scrub the clock or a live feed is unavailable, the game’s shared timetable takes over seamlessly.',
    },
    {
      q: 'How is it different from a standard 2D Stockholm metro map?',
      a: 'Each line is rendered as a glowing tube at its real depth beneath Stockholm’s Copernicus DEM terrain and OpenStreetMap buildings. A slider morphs smoothly between true geography and the schematic SL line map, and a cutaway notch reveals how deep stations sit underground.',
    },
    {
      q: 'How do you dive onto a platform or save a long-exposure poster?',
      a: 'Click any station in the 3D view to drop straight onto its platform in the first-person game. The day-exposure button renders every train run of any chosen date into a downloadable A2-resolution poster.',
    },
  ],
};

/** Canonical FAQ entries for the C20 driver mode guide pages (/forarlage/ and /en/driver-mode/). */
export const DRIVER_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Hur startar man förarläget i Under Stockholm?',
      a: 'Gå in i spelet på valfri station och tryck K på tangentbordet, eller välj förarläge i pausmenyn. Den ordinarie trafiken kliver åt sidan så att du får köra ett C20-övningståg längs linjen från förarhytten.',
    },
    {
      q: 'Fungerar förarläget med tangentbord, handkontroll och mobil?',
      a: 'Ja. På dator styr du körkontrollen med W/S eller piltangenterna, öppnar dörrar med E, drar nödbroms med Mellanslag och lämnar hytten med Q. Handkontroll använder triggers eller styrkors, X/A för dörrar och B för nödbroms, och på mobil finns knappar på skärmen.',
    },
    {
      q: 'Hur räknas poängen vid stopptavlan och hur fungerar ATC?',
      a: 'En automatisk ATC-bromskurva (0,85 m/s²) räknar ut hur fort du får köra in mot varje stopptavla från maxhastigheten 80 km/h. Stannar du nosen under 0,5 m från tavlan får du 100 poäng, under 2 m ger 80 poäng, under 5 m ger 50 poäng, för kort stopp ger 15 och mer än 5 m förbi ger 0.',
    },
  ],
  en: [
    {
      q: 'How do you start driver mode in Under Stockholm?',
      a: 'Enter the game at any station and press K on your keyboard, or pick driver mode from the pause menu. Regular service steps aside so you can drive a practice C20 metro train from the cab.',
    },
    {
      q: 'Does driver mode work with keyboard, gamepad and mobile?',
      a: 'Yes. On desktop use W/S or arrow keys for the master controller, E for doors, Space for the emergency brake and Q to leave the cab. Gamepads use triggers or the d-pad, X/A for doors and B for emergency brake, and mobile devices show on-screen controls.',
    },
    {
      q: 'How do stop-board scoring and the ATC braking curve work?',
      a: 'An automatic ATC approach curve (0.85 m/s²) calculates the safe speed down from the 80 km/h line limit toward each platform’s stop board. Stopping within 0.5 m earns 100 points, within 2 m earns 80, within 5 m earns 50, stopping more than 5 m short earns 15 and overshooting past 5 m scores 0.',
    },
  ],
};

interface GuidePageOptions {
  base: string;
  lang: Lang;
  lastMod: string;
  landingOnly: boolean;
  svSlug: string;
  enSlug: string;
  breadcrumbName: string;
  title: string;
  description: string;
  imgAlt: string;
  h1: string;
  lead: string;
  stats: ReadonlyArray<{ label: string; value: string }>;
  ctas: ReadonlyArray<{ href: string; label: string; primary?: boolean }>;
  bodyHtml: string;
  speakableSelectors: readonly string[];
  about: ReadonlyArray<Record<string, string>>;
  faq: readonly FaqItem[];
  footerLinks: ReadonlyArray<{ href: string; label: string }>;
}

/** Shared zero-JS static guide page renderer used by /kymlinge/, /natet/ and /forarlage/ (and their English pairs). */
function renderGuidePage(opts: GuidePageOptions): string {
  const { base, lang, lastMod, landingOnly, svSlug, enSlug } = opts;
  const isSv = lang === 'sv';
  const pageUrl = `${base}${isSv ? svSlug : enSlug}`;
  const svUrl = `${base}${svSlug}`;
  const enUrl = `${base}${enSlug}`;
  const homeRel = '../';
  const langSwitchHref = isSv ? `../${enSlug}` : `../../${svSlug}`;
  const rootPrefix = isSv ? '../' : '../../';
  const manifestHref = '../manifest.webmanifest';
  const mdUrl = `${pageUrl}index.md`;
  const ogImg = `${base}${isSv ? 'og-sv.jpg' : 'og-en.jpg'}`;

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
          { '@type': 'ListItem', position: 2, name: opts.breadcrumbName, item: pageUrl },
        ],
      },
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: opts.title,
        description: opts.description,
        inLanguage: lang,
        datePublished: lastMod,
        dateModified: lastMod,
        isPartOf: { '@id': `${base}#website` },
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: [...opts.speakableSelectors] },
        about: [...opts.about],
      },
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        inLanguage: lang,
        mainEntity: opts.faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  const statsHtml = opts.stats
    .map((s) => `          <div><dt>${escapeHtml(s.label)}</dt><dd>${escapeHtml(s.value)}</dd></div>`)
    .join('\n');

  const playActions = landingOnly
    ? ''
    : `        <div class="actions">
${opts.ctas.map((c) => `          <a class="${c.primary ? 'cta' : 'cta-secondary'}" href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a>`).join('\n')}
        </div>`;

  const faqHtml = opts.faq
    .map(
      (item) => `          <details class="faq-item">
            <summary>${escapeHtml(item.q)}</summary>
            <p>${escapeHtml(item.a)}</p>
          </details>`,
    )
    .join('\n');

  const footNav = opts.footerLinks.map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`).join(' · ');

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${escapeHtml(opts.title)}</title>
    <meta name="description" content="${escapeHtml(opts.description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="author" content="${SITE_META.authorName}" />
    <meta name="application-name" content="${SITE_META.name}" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <link rel="alternate" hreflang="sv" href="${escapeHtml(svUrl)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(svUrl)}" />
    <link rel="alternate" type="text/markdown" href="${escapeHtml(mdUrl)}" title="${escapeHtml(opts.title)} (Markdown)" />
    <link rel="alternate" type="text/plain" href="${escapeHtml(`${base}llms.txt`)}" title="LLMs summary" />
    <link rel="author" href="${SITE_META.authorUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE_META.name}" />
    <meta property="og:title" content="${escapeHtml(opts.title)}" />
    <meta property="og:description" content="${escapeHtml(opts.description)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:locale" content="${isSv ? 'sv_SE' : 'en_GB'}" />
    <meta property="og:locale:alternate" content="${isSv ? 'en_GB' : 'sv_SE'}" />
    <meta property="og:image" content="${escapeHtml(ogImg)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(opts.imgAlt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(opts.title)}" />
    <meta name="twitter:description" content="${escapeHtml(opts.description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImg)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(opts.imgAlt)}" />
    <meta name="theme-color" content="#050608" />
    <link rel="icon" href="${rootPrefix}favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${rootPrefix}apple-touch-icon.png" />
    <link rel="manifest" href="${manifestHref}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <style>
      :root { --bg: #050608; --ink: #eef2f8; --muted: #a9b4c4; --rule: rgba(255, 255, 255, 0.14); --blue: #1c63c4; --commuter: #f266a6; --amber: #ffb444; --font: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color-scheme: dark; }
      *, *::before, *::after { box-sizing: border-box; }
      html, body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font); line-height: 1.6; -webkit-font-smoothing: antialiased; }
      a { color: var(--ink); text-underline-offset: 3px; text-decoration-color: rgba(238, 242, 248, 0.4); }
      a:hover { text-decoration-color: var(--ink); }
      a:focus-visible, summary:focus-visible { outline: 3px solid var(--amber); outline-offset: 2px; }
      .skip-link { position: absolute; left: -9999px; top: 8px; padding: 8px 14px; background: var(--blue); color: #fff; font-weight: 700; text-decoration: none; border-radius: 6px; }
      .skip-link:focus { left: 12px; z-index: 10; }
      .wrap { width: min(760px, 100%); margin: 0 auto; padding: 28px 18px 64px; }
      .topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--rule); font-size: 0.94rem; }
      .sign { display: inline-block; margin-top: 28px; padding: 0.45em 1.1em; font-size: clamp(1rem, 4.4vw, 1.5rem); font-weight: 600; text-transform: uppercase; background: linear-gradient(180deg, #2449a6, #1b3a8f 55%, #183482); border-bottom: 0.18em solid #f2c200; border-radius: 2px; color: #fff; text-decoration: none; }
      h1 { margin: 20px 0 10px; font-size: clamp(1.5rem, 5vw, 2.15rem); line-height: 1.15; text-wrap: balance; }
      .lead { margin: 0 0 24px; color: var(--muted); font-size: 1.05rem; max-width: 62ch; }
      .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px 20px; margin: 0 0 28px; padding: 14px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
      .stats dt { font-size: 0.85rem; color: var(--muted); }
      .stats dd { margin: 2px 0 0; font-size: 1.1rem; font-weight: 700; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 0 0 36px; }
      .cta, .cta-secondary { display: inline-block; padding: 12px 20px; border-radius: 8px; font-weight: 600; text-decoration: none; }
      .cta { background: var(--blue); color: #fff; }
      .cta:hover { background: #2371db; }
      .cta-secondary { border: 1px solid rgba(255, 255, 255, 0.28); color: var(--ink); }
      .cta-secondary:hover { border-color: var(--ink); }
      section { margin-top: 34px; }
      h2 { margin: 0 0 10px; padding-left: 12px; border-left: 4px solid var(--blue); font-size: 1.3rem; }
      .accent-commuter h2 { border-left-color: var(--commuter); }
      p { margin: 0 0 14px; max-width: 64ch; }
      ul { margin: 0 0 16px; padding-left: 20px; max-width: 64ch; }
      li { margin-bottom: 8px; }
      .guide-list { list-style: none; margin: 14px 0 0; padding: 0; max-width: none; border-top: 1px solid var(--rule); }
      .guide-row { margin: 0; padding: 13px 0; border-bottom: 1px solid var(--rule); }
      .guide-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
      .guide-head h3 { margin: 0; font-size: 1.04rem; }
      .guide-play { font-size: 0.9rem; font-weight: 600; white-space: nowrap; }
      .guide-meta { margin: 4px 0 0; font-size: 0.9rem; color: var(--muted); max-width: none; }
      .guide-note { margin: 6px 0 0; font-size: 0.94rem; color: var(--ink); max-width: 64ch; }
      kbd { display: inline-block; padding: 0.05em 0.42em; border: 1px solid rgba(255, 255, 255, 0.28); border-bottom-width: 2px; border-radius: 5px; font: 600 0.85em/1.4 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; background: rgba(255, 255, 255, 0.06); }
      .faq-item { border-top: 1px solid var(--rule); padding: 12px 0; }
      .faq-item:last-of-type { border-bottom: 1px solid var(--rule); }
      .faq-item summary { cursor: pointer; font-weight: 600; }
      .faq-item p { margin: 10px 0 2px; color: var(--muted); }
      .foot { margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 0.88rem; }
      .foot p { margin: 6px 0; max-width: none; }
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
        <h1>${escapeHtml(opts.h1)}</h1>
        <p class="lead">${escapeHtml(opts.lead)}</p>
        <dl class="stats">
${statsHtml}
        </dl>
${playActions}
${opts.bodyHtml}
        <section id="faq" aria-labelledby="heading-faq">
          <h2 id="heading-faq">${isSv ? 'Vanliga frågor' : 'Frequently asked questions'}</h2>
${faqHtml}
        </section>
      </main>
      <footer class="foot">
        <p>${
          isSv
            ? `Ett spel från <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a>, av <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Inte kopplat till SL`
            : `A <a href="${SITE_META.publisherUrl}" translate="no">${SITE_META.publisherName}</a> game by <a href="${SITE_META.authorUrl}" rel="author" translate="no">${SITE_META.authorName}</a> · Not affiliated with SL`
        }</p>
        <p>${footNav}</p>
      </footer>
    </div>
  </body>
</html>
`;
}

function kymlingeHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const isSv = lang === 'sv';
  const stationsRel = isSv ? '../stationer/' : '../stations/';
  const networkRel = isSv ? '../natet/' : '../network/';
  const driverRel = isSv ? '../forarlage/' : '../driver-mode/';
  return renderGuidePage({
    base,
    lang,
    lastMod,
    landingOnly,
    svSlug: 'kymlinge/',
    enSlug: 'en/kymlinge/',
    breadcrumbName: isSv ? 'Kymlinge och Silverpilen' : 'Kymlinge and Silverpilen',
    title: isSv
      ? 'Kymlinge och Silverpilen | Spökstationen i Under Stockholm'
      : 'Kymlinge and Silverpilen | The Ghost Station in Under Stockholm',
    description: isSv
      ? 'Utforska Stockholms oöppnade spökstation Kymlinge i 3D i webbläsaren: möt Silverpilen en gång i timmen, hitta ledtrådarna och gå spökvandringen från 1977.'
      : 'Explore Stockholm’s unopened ghost station Kymlinge in 3D in your browser: board Silverpilen once an hour, follow the clues and walk the 1977 night watchman’s round.',
    imgAlt: isSv
      ? 'Under Stockholm: spökstationen Kymlinge och Silverpilen i Stockholms tunnelbana i webbläsaren.'
      : 'Under Stockholm: Kymlinge ghost station and Silverpilen in the Stockholm metro browser game.',
    h1: isSv ? 'Kymlinge och Silverpilen i Under Stockholm' : 'Kymlinge and Silverpilen in Under Stockholm',
    lead: isSv
      ? 'Kymlinge är Stockholms oöppnade spökstation på blå linjen mellan Hallonbergen och Kista. I Under Stockholm kan du kliva av från Silverpilen på den råa betongperrongen, följa ledtrådarna och gå nattvaktens runda från 1977, direkt i webbläsaren.'
      : 'Kymlinge is Stockholm’s unopened ghost station on the blue metro line between Hallonbergen and Kista. In Under Stockholm you can step off Silverpilen onto the raw concrete platform, follow the clues and walk the 1977 night watchman’s round right in your browser.',
    stats: [
      { label: isSv ? 'Linje' : 'Line', value: isSv ? 'Blå linjen (linje 11)' : 'Blue line (route 11)' },
      { label: isSv ? 'Mellan' : 'Between', value: 'Hallonbergen & Kista' },
      { label: 'Silverpilen', value: isSv ? 'En gång i timmen' : 'Once an hour' },
      { label: isSv ? 'Stannad klocka' : 'Stopped clock', value: '03.47 (1977)' },
    ],
    ctas: [
      { href: '../?station=Hallonbergen', label: isSv ? 'Vänta på Silverpilen vid Hallonbergen' : 'Wait for Silverpilen at Hallonbergen', primary: true },
      { href: '../?station=T-Centralen', label: isSv ? 'Börja ledtrådarna på T-Centralen' : 'Start the clues at T-Centralen' },
    ],
    speakableSelectors: ['.lead', '#how-to-visit p:first-of-type'],
    about: [
      { '@type': 'SubwayStation', name: 'Kymlinge', sameAs: WIKIDATA.kymlinge },
      { '@type': 'Thing', name: 'Silverpilen', sameAs: WIKIDATA.silverpilen },
      { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
    ],
    faq: KYMLINGE_FAQ[lang],
    bodyHtml: `        <section id="how-to-visit" aria-labelledby="heading-visit">
          <h2 id="heading-visit">${isSv ? 'Så tar du dig till Kymlinge i spelet' : 'How to visit Kymlinge in the game'}</h2>
          <p>${
            isSv
              ? 'Det finns två vägar in till spökstationen i Under Stockholm: vänta på det silverfärgade spöktåget Silverpilen längs blå linjens Akallagren (spår 1, riktning Akalla), eller gå till fots genom tunneln förbi vändspåret.'
              : 'There are two ways into the ghost station in Under Stockholm: wait for the silver ghost train Silverpilen along the blue line’s Akalla branch (track 1, westbound), or walk through the dark tunnel past the turnback cavern.'
          }</p>
          <ul>
            <li>${
              isSv
                ? '<strong>Silverpilen går en gång i timmen:</strong> tåget glider ljudlöst västerut, stannar 16 sekunder vid en ordinarie station före Kymlinge och öppnar sedan dörrarna på Kymlinge i 32 sekunder innan det försvinner in i tunneln mot Kista.'
                : '<strong>Silverpilen runs once an hour:</strong> the train glides silently west, pauses for 16 seconds at one active station before Kymlinge, then opens its doors at Kymlinge for 32 seconds before fading into the tunnel toward Kista.'
            }</li>
            <li>${
              isSv
                ? '<strong>Stanna kvar ombord:</strong> den som inte kliver av i Kymlinge vaknar upp på Kungsträdgården klockan 05.00 på morgonen.'
                : '<strong>Stay aboard:</strong> anyone who rides past Kymlinge wakes up at Kungsträdgården at 05:00 in the morning.'
            }</li>
            <li>${
              isSv
                ? '<strong>Ledtrådar från T-Centralen:</strong> i personalrummet på T-Centralen börjar spåren som leder fram till ett låst skåp på Kymlinge och berättelsen om Silverpilen.'
                : '<strong>Clues from T-Centralen:</strong> inside T-Centralen’s staff room you find clues that lead to a locked cabinet at Kymlinge and the story of Silverpilen.'
            }</li>
          </ul>
        </section>
        <section id="ghost-walk" aria-labelledby="heading-walk">
          <h2 id="heading-walk">${isSv ? 'Nattvaktens spökvandring från 1977' : 'The 1977 night watchman’s walk'}</h2>
          <p>${
            isSv
              ? 'På perrongen står en lykta på en låda bredvid stationsklockan som stannade på 03.47. Tänder du lyktan dyker nattvakten från 1977 upp längre bort längs perrongen och tonar bort när du kommer fram, fem stopp runt stationen.'
              : 'On the platform, a lantern rests on a crate next to the station clock frozen at 03.47. Light the lantern and the 1977 night watchman appears further down the concrete platform, fading as you approach across five stops around the station.'
          }</p>
          <p>${
            isSv
              ? 'Vid det sista stoppet får du säga att han kan gå hem. Då börjar den stannade klockan på Kymlinge ticka igen och visar därefter rätt Stockholmstid.'
              : 'At the final stop you tell him he can go home. The stopped clock at Kymlinge starts running again and keeps real Stockholm time from then on.'
          }</p>
        </section>`,
    footerLinks: [
      { href: '../', label: isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
      { href: stationsRel, label: isSv ? 'Alla stationer' : 'All stations' },
      { href: networkRel, label: isSv ? '3D-karta i realtid' : '3D live map' },
      { href: driverRel, label: isSv ? 'Förarläge (C20)' : 'C20 driver mode' },
      { href: SITE_META.repoUrl, label: isSv ? 'Koden på GitHub' : 'Code on GitHub' },
    ],
  });
}

function networkMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const faq = NETWORK_FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Stockholms tunnelbana i 3D i realtid | Under Stockholm

> Se hela Stockholms tunnelbana och pendeltåg i 3D på verkligt djup under stadens kullar, vatten och hus. Alla ${cat.uniqueStations.length} ordinarie stationer (${cat.metroCount} tunnelbana och ${cat.railCount} pendeltåg) samt SL:s tåg i realtid via Trafiklab GTFS Regional, gratis direkt i webbläsaren.

- Öppna 3D-kartan direkt: ${base}?natet
- Hoppa ner till T-Centralen: ${base}?station=T-Centralen
- Alla stationer: ${base}stationer/
- Engelsk version: ${base}en/network/

## Så fungerar 3D-kartan

Varje linje ritas som ett lysande rör på sitt verkliga djup under ett genomskinligt Stockholm byggt av höjddata från Copernicus DEM och byggnader från OpenStreetMap. Blå, röda och gröna linjen syns under staden tillsammans med det rosa pendeltåget ut till Uppsala, Bålsta, Märsta, Södertälje, Gnesta och Nynäshamn, inklusive Citybanans djupa stationer.

## Realtidståg, tidskontroll och långtidsexponering

- **SL:s tåg i realtid:** varje tåg är en lysande punkt med svans i linjens färg och följer SL:s avgångar via Trafiklab GTFS Regional.
- **Geografi till linjekarta:** ett reglage morfar steglöst mellan Stockholms riktiga geografi och den schematiska SL-kartan.
- **Genomskärning och sann skala:** skär upp marken för att se rören under vatten och berg, eller växla till sann höjdskala.
- **Ett dygn på en minut och dagsexponering:** snabbspola dygnet, klicka på en station för att dyka direkt ner på perrongen eller spara hela dygnets tågrörelser som en A2-poster.

## Vanliga frågor

${faq}
`;
  }
  return `# Stockholm Metro 3D Live Map | Under Stockholm

> Explore Stockholm's entire metro and commuter rail network in 3D at real depths beneath the city's hills, water and buildings. All ${cat.uniqueStations.length} active stations (${cat.metroCount} metro and ${cat.railCount} commuter rail) with live SL trains via Trafiklab GTFS Regional, free in your browser.

- Open the live 3D map: ${base}en/?natet
- Dive onto T-Centralen: ${base}en/?station=T-Centralen
- All stations directory: ${base}en/stations/
- Swedish version: ${base}natet/

## How the 3D network map works

Every line is drawn as a glowing tube at its real depth under a translucent Stockholm built from Copernicus DEM terrain and OpenStreetMap buildings. The blue, red and green metro lines sit beneath the city alongside the pink commuter trains out to Uppsala, Bålsta, Märsta, Södertälje, Gnesta and Nynäshamn, including Citybanan's deep underground stations.

## Live trains, time scrubbing and long-exposure posters

- **Live SL trains:** every train moves as a glowing point with a fading trail in its line colour, driven by Trafiklab GTFS Regional departures.
- **Geography to schematic morph:** one slider morphs smoothly between true Stockholm geography and the schematic SL line map.
- **Cross-section and true scale:** cut a notch into the ground to see tunnels under water and rock, or switch to true vertical scale.
- **A day in a minute and day posters:** scrub through 24 hours, click any station to dive straight onto its platform, or export any date's full traffic as an A2-resolution poster.

## Frequently asked questions

${faq}
`;
}

function networkHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const stationsRel = isSv ? '../stationer/' : '../stations/';
  const driverRel = isSv ? '../forarlage/' : '../driver-mode/';
  return renderGuidePage({
    base,
    lang,
    lastMod,
    landingOnly,
    svSlug: 'natet/',
    enSlug: 'en/network/',
    breadcrumbName: isSv ? '3D-karta i realtid' : '3D live map',
    title: isSv
      ? 'Stockholms tunnelbana i 3D i realtid | Under Stockholm'
      : 'Stockholm Metro 3D Live Map | Under Stockholm',
    description: isSv
      ? 'Se hela Stockholms tunnelbana och pendeltåg i 3D på verkligt djup med SL:s tåg i realtid, Copernicus-terräng, OpenStreetMap-hus och dagsexponeringar.'
      : 'Explore Stockholm’s metro and commuter trains on a live 3D map at real depths beneath Copernicus terrain and OpenStreetMap buildings, with one-click diving.',
    imgAlt: isSv
      ? 'Under Stockholm: interaktiv 3D-karta över Stockholms tunnelbana och pendeltåg i realtid.'
      : 'Under Stockholm: interactive 3D live map of the Stockholm metro and commuter rail network.',
    h1: isSv ? 'Stockholms tunnelbana och pendeltåg i 3D' : 'Stockholm Metro and Commuter Rail in 3D',
    lead: isSv
      ? `Se hela nätet samtidigt i 3D på verkligt djup under Stockholm: alla ${cat.uniqueStations.length} ordinarie stationer (${cat.metroCount} tunnelbana och ${cat.railCount} pendeltåg) med SL:s tåg i realtid, höjddata från Copernicus DEM och direktdyk ner på valfri perrong.`
      : `See the entire network at once in 3D at its real depth beneath Stockholm: all ${cat.uniqueStations.length} active stations (${cat.metroCount} metro and ${cat.railCount} commuter rail) with live SL trains, Copernicus DEM terrain and one-click diving onto any platform.`,
    stats: [
      { label: isSv ? 'Stationer i 3D' : 'Stations in 3D', value: `${cat.uniqueStations.length} + Kymlinge` },
      { label: isSv ? 'Linjer / delsträckor' : 'Lines / routes', value: `${cat.shownLines} / ${cat.routeCount}` },
      { label: isSv ? 'Terräng och hus' : 'Terrain and buildings', value: 'Copernicus DEM + OSM' },
      { label: isSv ? 'Realtidsdata' : 'Live train feed', value: 'Trafiklab GTFS' },
    ],
    ctas: [
      { href: '../?natet', label: isSv ? 'Öppna 3D-kartan i realtid' : 'Open the live 3D map', primary: true },
      { href: '../?station=T-Centralen', label: isSv ? 'Hoppa ner till T-Centralen' : 'Dive onto T-Centralen' },
    ],
    speakableSelectors: ['.lead', '#how-it-works p:first-of-type'],
    about: [
      { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
      { '@type': 'Thing', name: isSv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail },
      { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
    ],
    faq: NETWORK_FAQ[lang],
    bodyHtml: `        <section id="how-it-works" aria-labelledby="heading-map">
          <h2 id="heading-map">${isSv ? 'Så fungerar 3D-kartan' : 'How the 3D network map works'}</h2>
          <p>${
            isSv
              ? 'Varje tunnelbanelinje och pendeltågslinje ritas som ett lysande rör på sitt verkliga djup under ett genomskinligt Stockholm. Marken hämtar höjder från Copernicus DEM GLO-30 och stadens kvarter från OpenStreetMap, så att du ser hur Kungsträdgården ligger djupt under havet medan Tekniska högskolan ligger inne i Östermalms berg.'
              : 'Every metro and commuter line is drawn as a glowing tube at its true depth beneath a translucent Stockholm. Ground elevations come from Copernicus DEM GLO-30 and city blocks from OpenStreetMap, showing Kungsträdgården far beneath the sea and Tekniska högskolan inside Östermalm’s bedrock.'
          }</p>
          <ul>
            <li>${
              isSv
                ? '<strong>Tunnelbana och pendeltåg ihop:</strong> blå, röda och gröna linjen plus det rosa pendeltåget ut till Uppsala, Bålsta, Märsta, Södertälje, Gnesta och Nynäshamn, med Citybanans stationer djupt under innerstaden.'
                : '<strong>Metro and commuter rail together:</strong> the blue, red and green metro lines plus the pink commuter trains out to Uppsala, Bålsta, Märsta, Södertälje, Gnesta and Nynäshamn, with Citybanan’s stations deep under the city centre.'
            }</li>
            <li>${
              isSv
                ? '<strong>Genomskärning och sann skala:</strong> knappen Genomskärning öppnar ett tvärsnitt i marken framför blicken, och Sann skala växlar från förstärkt djup till exakta proportioner.'
                : '<strong>Cross-section and true scale:</strong> the cutaway notch slices into the ground in front of your view, and true scale switches from stretched depth to exact 1:1 proportions.'
            }</li>
            <li>${
              isSv
                ? '<strong>Geografi till SL-karta:</strong> dra ett reglage för att morfa steglöst mellan verklig Stockholmsgeografi och den schematiska linjekartan medan tågen fortsätter rulla.'
                : '<strong>Geography to SL map morph:</strong> drag one slider to morph smoothly between true Stockholm geography and the schematic line diagram while live trains keep moving.'
            }</li>
          </ul>
        </section>
        <section id="live-and-posters" aria-labelledby="heading-live">
          <h2 id="heading-live">${isSv ? 'Realtidståg, tidskontroll och dagsexponeringar' : 'Live trains, time scrubbing and day posters'}</h2>
          <p>${
            isSv
              ? 'Varje tåg visas som en ljuspunkt med avtonande spår i linjens färg, driven av SL:s avgångar via Trafiklab GTFS Regional. Stationerna andas i takt med vardagens påstigande, andra spelare syns som eldflugor och varje avgång kan spela en mjuk ton.'
              : 'Every train moves as a glowing point with a fading trail in its line colour, driven by SL’s departures via Trafiklab GTFS Regional. Stations breathe in proportion to weekday boardings, nearby players glow as fireflies and each departure can sound a soft note.'
          }</p>
          <p>${
            isSv
              ? 'Med tidskontrollen kan du köra ett helt dygn på en minut, klicka på vilken station som helst för att dyka rakt ner på perrongen i spelet, eller rita en unik långtidsexponering i A2-upplösning för valfritt datum.'
              : 'Use the time scrubber to watch a whole day pass in a minute, click any station to dive straight onto its platform in the game, or render a unique A2-resolution long-exposure poster for any date.'
          }</p>
        </section>`,
    footerLinks: [
      { href: '../', label: isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
      { href: stationsRel, label: isSv ? 'Alla stationer' : 'All stations' },
      { href: driverRel, label: isSv ? 'Förarläge (C20)' : 'C20 driver mode' },
      { href: '../kymlinge/', label: isSv ? 'Kymlinge och Silverpilen' : 'Kymlinge and Silverpilen' },
      { href: SITE_META.repoUrl, label: isSv ? 'Koden på GitHub' : 'Code on GitHub' },
    ],
  });
}

function driverMarkdown(base: string, lang: Lang): string {
  const isSv = lang === 'sv';
  const faq = DRIVER_FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Kör C20 i Stockholms tunnelbana | Förarläge i Under Stockholm

> I Under Stockholm kan du kliva in i förarhytten på ett C20-övningståg och köra själv i Stockholms tunnelbana direkt i webbläsaren. Styr körkontrollen (-5 till +4), följ ATC-bromskurvan från 80 km/h och samla upp till 100 poäng per station genom att stanna exakt vid stopptavlan.

- Starta vid Kungsträdgården (tryck K för hytten): ${base}?station=Kungstr%C3%A4dg%C3%A5rden
- Starta vid T-Centralen (tryck K för hytten): ${base}?station=T-Centralen
- Alla stationer: ${base}stationer/
- Engelsk version: ${base}en/driver-mode/

## Kontroller i C20-hytten

- **Tangentbord:** \`K\` öppnar och stänger förarläget, \`W\` / \`S\` eller piltangenterna styr körkontrollen (-5 till +4), \`E\` öppnar och stänger dörrar, \`Mellanslag\` drar nödbroms och \`Q\` lämnar hytten.
- **Handkontroll:** höger och vänster trigger (eller styrkors) styr körkontrollen, \`X\` eller \`A\` sköter dörrarna, \`B\` drar nödbroms och \`Back\` lämnar hytten.
- **Mobil och surfplatta:** öppna förarläget från pausmenyn och kör med knapparna på skärmen.

## ATC-bromskurva och poäng vid stopptavlan

Linjehastigheten är 80 km/h och en automatisk ATC-kurva (0,85 m/s²) visar högsta tillåtna hastighet in mot varje stations stopptavla. När du stannar mäts avståndet mellan tågets nos och tavlan:

- Under 0,5 m: 100 poäng
- Under 2 m: 80 poäng
- Under 5 m: 50 poäng
- Mer än 5 m för kort: 15 poäng
- Mer än 5 m förbi tavlan: 0 poäng

## Vanliga frågor

${faq}
`;
  }
  return `# Drive a Stockholm Metro C20 Train | Under Stockholm

> In Under Stockholm you can step into the cab of a practice SL C20 train and drive Stockholm's metro directly in your browser. Operate the master controller (-5 to +4), stay inside the ATC braking curve from 80 km/h and score up to 100 points per station by stopping right at the stop board.

- Start at Kungsträdgården (press K for the cab): ${base}en/?station=Kungstr%C3%A4dg%C3%A5rden
- Start at T-Centralen (press K for the cab): ${base}en/?station=T-Centralen
- All stations directory: ${base}en/stations/
- Swedish version: ${base}forarlage/

## Controls in the C20 cab

- **Keyboard:** \`K\` enters or leaves driver mode, \`W\` / \`S\` or arrow keys move the master controller (-5 to +4), \`E\` operates doors, \`Space\` pulls the emergency brake and \`Q\` exits the cab.
- **Gamepad:** right and left triggers (or d-pad) move the master controller, \`X\` or \`A\` operates doors, \`B\` pulls the emergency brake and \`Back\` exits the cab.
- **Mobile and tablet:** open driver mode from the pause menu and use the on-screen controls.

## ATC braking curve and stop-board scoring

The line limit is 80 km/h and an automatic ATC approach curve (0.85 m/s²) calculates safe braking speed toward every station's stop board. Each stop grades how close the nose stops to the board:

- Within 0.5 m: 100 points
- Within 2 m: 80 points
- Within 5 m: 50 points
- More than 5 m short: 15 points
- More than 5 m past the board: 0 points

## Frequently asked questions

${faq}
`;
}

function driverHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const isSv = lang === 'sv';
  const stationsRel = isSv ? '../stationer/' : '../stations/';
  const networkRel = isSv ? '../natet/' : '../network/';
  return renderGuidePage({
    base,
    lang,
    lastMod,
    landingOnly,
    svSlug: 'forarlage/',
    enSlug: 'en/driver-mode/',
    breadcrumbName: isSv ? 'Förarläge (C20)' : 'C20 driver mode',
    title: isSv
      ? 'Kör C20 i Stockholms tunnelbana | Förarläge i Under Stockholm'
      : 'Drive a Stockholm Metro C20 Train | Under Stockholm',
    description: isSv
      ? 'Kör ett C20-tåg i Stockholms tunnelbana direkt i webbläsaren: körkontroll (-5 till +4), ATC-bromskurva, dörrstyrning och poäng vid varje stopptavla.'
      : 'Drive a Stockholm metro C20 train from the cab in your browser: master controller (-5 to +4), ATC braking curve, door controls and stop-board scoring.',
    imgAlt: isSv
      ? 'Under Stockholm: kör ett C20-tunnelbanetåg från förarhytten i webbläsaren.'
      : 'Under Stockholm: drive a Stockholm metro C20 train from the cab in your browser.',
    h1: isSv ? 'Kör C20 i Stockholms tunnelbana' : 'Drive a Stockholm Metro C20 Train',
    lead: isSv
      ? 'Kliv in i förarhytten på ett C20-övningståg direkt i webbläsaren, helt gratis utan nedladdning. Styr körkontrollen från -5 till +4, håll dig under ATC-bromskurvan och sätt nosen exakt vid varje stations stopptavla.'
      : 'Step into the cab of a practice SL C20 train right in your browser, free with no download. Move the master controller from -5 to +4, follow the ATC braking curve and line up the nose with each station’s stop board.',
    stats: [
      { label: isSv ? 'Tågtyp' : 'Rolling stock', value: 'SL C20' },
      { label: isSv ? 'Toppfart' : 'Top speed', value: '80 km/h' },
      { label: isSv ? 'Körkontroll' : 'Controller', value: isSv ? '-5 till +4' : '-5 to +4' },
      { label: isSv ? 'Perfekt stopp' : 'Perfect stop', value: isSv ? '< 0,5 m (100 p)' : '< 0.5 m (100 pts)' },
    ],
    ctas: [
      { href: '../?station=Kungstr%C3%A4dg%C3%A5rden', label: isSv ? 'Starta vid Kungsträdgården (tryck K)' : 'Start at Kungsträdgården (press K)', primary: true },
      { href: '../?station=T-Centralen', label: isSv ? 'Starta vid T-Centralen (tryck K)' : 'Start at T-Centralen (press K)' },
    ],
    speakableSelectors: ['.lead', '#cab-controls p:first-of-type'],
    about: [
      { '@type': 'Thing', name: 'SL C20', sameAs: WIKIDATA.c20 },
      { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
      { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
    ],
    faq: DRIVER_FAQ[lang],
    bodyHtml: `        <section id="cab-controls" aria-labelledby="heading-controls">
          <h2 id="heading-controls">${isSv ? 'Så kör du övningståget i hytten' : 'How the C20 cab driver mode works'}</h2>
          <p>${
            isSv
              ? 'Tryck <kbd>K</kbd> var som helst längs linjen (eller välj förarläge i pausmenyn) för att starta ett eget C20-övningståg. Den ordinarie trafiken pausas åt sidan medan du kör, så att spåret ligger fritt mot slutstationen.'
              : 'Press <kbd>K</kbd> anywhere along the line (or choose driver mode in the pause menu) to step into a dedicated C20 practice train. Regular service steps aside while you drive so the track ahead stays clear to the terminal.'
          }</p>
          <ul>
            <li>${
              isSv
                ? '<strong>Tangentbord:</strong> <kbd>W</kbd>/<kbd>S</kbd> eller piltangenterna flyttar körkontrollen mellan -5 (broms) och +4 (pådrag), <kbd>E</kbd> öppnar och stänger dörrar, <kbd>Mellanslag</kbd> drar nödbroms och <kbd>Q</kbd> lämnar hytten.'
                : '<strong>Keyboard:</strong> <kbd>W</kbd>/<kbd>S</kbd> or arrow keys move the master controller from -5 (brake) to +4 (power), <kbd>E</kbd> opens and closes doors, <kbd>Space</kbd> pulls the emergency brake and <kbd>Q</kbd> leaves the cab.'
            }</li>
            <li>${
              isSv
                ? '<strong>Handkontroll och mobil:</strong> höger/vänster trigger eller styrkors reglerar pådrag och broms, X/A öppnar dörrar och B drar nödbroms. På mobil och surfplatta styrs allt med knappar på skärmen.'
                : '<strong>Gamepad and mobile:</strong> right/left triggers or the d-pad control power and braking, X/A work the doors and B pulls the emergency brake. Phones and tablets show dedicated on-screen controls.'
            }</li>
          </ul>
        </section>
        <section id="scoring" aria-labelledby="heading-scoring">
          <h2 id="heading-scoring">${isSv ? 'ATC-bromskurva och poäng vid stopptavlan' : 'ATC braking curve and stop-board scoring'}</h2>
          <p>${
            isSv
              ? 'Maxhastigheten på linjen är 80 km/h och en automatisk ATC-bromskurva (0,85 m/s²) räknar ut hur fort du kan närma dig varje perrong och ändå hinna stanna i tid.'
              : 'The line speed limit is 80 km/h and an automatic ATC approach curve (0.85 m/s²) continuously computes the maximum speed that still lets you stop in time at the next platform.'
          }</p>
          <ul>
            <li>${isSv ? '<strong>Under 0,5 m från stopptavlan:</strong> 100 poäng (perfekt stopp).' : '<strong>Within 0.5 m of the stop board:</strong> 100 points (perfect stop).'}</li>
            <li>${isSv ? '<strong>Under 2 m:</strong> 80 poäng.' : '<strong>Within 2 m:</strong> 80 points.'}</li>
            <li>${isSv ? '<strong>Under 5 m:</strong> 50 poäng.' : '<strong>Within 5 m:</strong> 50 points.'}</li>
            <li>${isSv ? '<strong>Mer än 5 m för kort:</strong> 15 poäng. <strong>Mer än 5 m förbi tavlan:</strong> 0 poäng.' : '<strong>More than 5 m short:</strong> 15 points. <strong>More than 5 m past the board:</strong> 0 points.'}</li>
          </ul>
        </section>`,
    footerLinks: [
      { href: '../', label: isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
      { href: stationsRel, label: isSv ? 'Alla stationer' : 'All stations' },
      { href: networkRel, label: isSv ? '3D-karta i realtid' : '3D live map' },
      { href: '../kymlinge/', label: isSv ? 'Kymlinge och Silverpilen' : 'Kymlinge and Silverpilen' },
      { href: SITE_META.repoUrl, label: isSv ? 'Koden på GitHub' : 'Code on GitHub' },
    ],
  });
}

/** Canonical FAQ entries for the Stockholm metro art walk guide pages (/konst/ and /en/art-walk/). */
export const ART_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Hur många stationer ingår i konstvandringen i Under Stockholm?',
      a: 'Den guidade konstvandringen omfattar alla 20 stationer längs blå linjen, från Kungsträdgården och T-Centralen ut till Akalla och Hjulsta. Utöver konstplaketterna har samtliga 100 tunnelbanestationer i spelet sina egna målningar, färger och skulpturer.',
    },
    {
      q: 'Hur startar man konstvandringen inne i spelet?',
      a: 'På perrongen vid varje blålinjestation finns en väggplakett om stationens konst. Gå fram och tryck E (eller använd-knappen på mobil) för att läsa och höra berättelsen om konsten och bocka av stationen i upptäcktsboken.',
    },
    {
      q: 'Är konsten i spelet exakta kopior av verkliga konstverk?',
      a: 'Nej. Varje station är en stiliserad, procedurgenererad tolkning inspirerad av färger, bergväggar och välkända motiv från Stockholms tunnelbana.',
    },
  ],
  en: [
    {
      q: 'How many stations are part of the art walk in Under Stockholm?',
      a: 'The guided art walk covers all 20 stations on the blue line, from Kungsträdgården and T-Centralen out to Akalla and Hjulsta. Beyond the plaques, all 100 metro stations in the game have their own painted vaults, colours and platform art.',
    },
    {
      q: 'How do you trigger the art walk inside the game?',
      a: 'Walk up to the wall plaque on any blue-line platform and press E (or the Use button on touch devices) to hear and read the story behind the station’s art and log it in your discovery book.',
    },
    {
      q: 'Are the artworks exact replicas of the real metro installations?',
      a: 'No. Every station is a stylized, procedurally generated interpretation inspired by the colours, rock caves and signature motifs of Stockholm’s metro.',
    },
  ],
};

/** Canonical FAQ entries for the Stockholm commuter trains (pendeltåg) guide pages (/pendeltag/ and /en/commuter-trains/). */
export const COMMUTER_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    {
      q: 'Vilka pendeltågslinjer och stationer finns i Under Stockholm?',
      a: 'Alla 54 ordinarie SL-pendeltågsstationer finns med på linje 40 (Uppsala C till Södertälje centrum via Arlanda C), linje 41 (Märsta till Södertälje centrum), linje 43 (Bålsta till Nynäshamn) och linje 48 (Södertälje centrum till Gnesta).',
    },
    {
      q: 'Vilka tåg rullar på pendeltåget och följer de realtid?',
      a: 'Pendeltåget körs med X60-tåg under kontaktledning i högre linjehastighet än tunnelbanan och följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional, med spelets egen tidtabell som reserv.',
    },
    {
      q: 'Hur byter man mellan tunnelbanan och pendeltåget i spelet?',
      a: 'Du kan gå genom gångarna mellan T-Centralen och Stockholm City, mellan Odenplans gröna linje och pendeltågsstationen Stockholm Odenplan, samt byta vid Farsta strand.',
    },
  ],
  en: [
    {
      q: 'Which Stockholm commuter rail lines and stations are included?',
      a: 'All 54 active SL pendeltåg stations are included across route 40 (Uppsala C to Södertälje centrum via Arlanda C), route 41 (Märsta to Södertälje centrum), route 43 (Bålsta to Nynäshamn) and route 48 (Södertälje centrum to Gnesta).',
    },
    {
      q: 'What rolling stock runs on the commuter lines and is it live?',
      a: 'Commuter routes run SL X60 trains under an overhead catenary at higher line speed than the metro, driven by live SL departures via Trafiklab GTFS Regional with an automatic shared timetable fallback.',
    },
    {
      q: 'How do you transfer between the metro and commuter trains in the game?',
      a: 'Walk directly through the underground passages linking T-Centralen with Stockholm City and Odenplan’s green line with Stockholm Odenplan, or change at Farsta strand.',
    },
  ],
};

function artMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const stations = cat.uniqueStations.filter((s) => (isSv ? s.artSv : s.artEn) !== null);
  const rows = stations
    .map((s) => {
      const art = (isSv ? s.artSv : s.artEn)!;
      const depth = s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : envLabel(s, lang);
      return `- **${s.name}** (${depth}): ${art[0]} | ${art[1]}`;
    })
    .join('\n');
  const faq = ART_FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Konst i Stockholms tunnelbana | Konstvandring i Under Stockholm

> Stockholms tunnelbana kallas ofta världens längsta konstgalleri. I webbläsarspelet Under Stockholm kan du gå en guidad konstvandring i 3D genom alla ${stations.length} stationer längs blå linjen, läsa plaketter på perrongerna och hoppa direkt till valfri station utan konto eller nedladdning.

- Börja vid Kungsträdgården: ${base}?station=Kungstr%C3%A4dg%C3%A5rden
- Hoppa till T-Centralen: ${base}?station=T-Centralen
- Alla 153 stationer: ${base}stationer/
- Engelsk version: ${base}en/art-walk/

## Alla ${stations.length} stationer i konstvandringen (blå linjen)

${rows}

## Vanliga frågor

${faq}
`;
  }
  return `# Stockholm Metro Art Walk | ${stations.length} Stations in Under Stockholm

> Stockholm's metro is often called the world's longest art gallery. In the free 3D browser game Under Stockholm you can follow a guided art walk across all ${stations.length} blue-line stations, read wall plaques on the platforms and jump straight to any station with no account or download.

- Start at Kungsträdgården: ${base}en/?station=Kungstr%C3%A4dg%C3%A5rden
- Jump to T-Centralen: ${base}en/?station=T-Centralen
- All 153 stations: ${base}en/stations/
- Swedish version: ${base}konst/

## All ${stations.length} art walk stations (Blue line)

${rows}

## Frequently asked questions

${faq}
`;
}

function artHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const stations = cat.uniqueStations.filter((s) => (isSv ? s.artSv : s.artEn) !== null);
  const stationsRel = isSv ? '../stationer/' : '../stations/';
  const networkRel = isSv ? '../natet/' : '../network/';
  const commuterRel = isSv ? '../pendeltag/' : '../commuter-trains/';
  const driverRel = isSv ? '../forarlage/' : '../driver-mode/';

  const itemsHtml = stations
    .map((s) => {
      const art = (isSv ? s.artSv : s.artEn)!;
      const meta = [
        isSv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
        envLabel(s, lang),
        s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
      ]
        .filter(Boolean)
        .join(' · ');
      const playLink = landingOnly
        ? ''
        : `<a class="guide-play" href="../?station=${encodeURIComponent(s.name)}">${isSv ? 'Besök i spelet' : 'Visit in game'}</a>`;
      return `            <li class="guide-row" id="${s.slug}">
              <div class="guide-head">
                <h3>${escapeHtml(s.name)}</h3>
                ${playLink}
              </div>
              <p class="guide-meta">${escapeHtml(meta)}</p>
              <p class="guide-note"><strong>${escapeHtml(art[0])}:</strong> ${escapeHtml(art[1])}</p>
            </li>`;
    })
    .join('\n');

  return renderGuidePage({
    base,
    lang,
    lastMod,
    landingOnly,
    svSlug: 'konst/',
    enSlug: 'en/art-walk/',
    breadcrumbName: isSv ? 'Konstvandring' : 'Art walk',
    title: isSv
      ? 'Konst i Stockholms tunnelbana | Konstvandring i Under Stockholm'
      : 'Stockholm Metro Art Walk | 20 Stations in Under Stockholm',
    description: isSv
      ? 'Gå konstvandringen genom 20 stationer på blå linjen i Stockholms tunnelbana i 3D: T-Centralen, Kungsträdgården, Rådhuset, Solna centrum och Hjulsta.'
      : 'Follow the guided 3D art walk across all 20 blue-line stations in the Stockholm metro: T-Centralen, Kungsträdgården, Rådhuset, Solna centrum and more.',
    imgAlt: isSv
      ? 'Under Stockholm: konstvandring i Stockholms tunnelbana med blå rankor på T-Centralen.'
      : 'Under Stockholm: Stockholm metro art walk featuring the blue vines at T-Centralen.',
    h1: isSv ? 'Konstvandring i Stockholms tunnelbana' : 'Stockholm Metro Art Walk in 3D',
    lead: isSv
      ? `Stockholms tunnelbana kallas världens längsta konstgalleri. I Under Stockholm har alla ${stations.length} stationer längs blå linjen en egen konstplakett på perrongen, och samtliga 100 tunnelbanestationer byggs med sina egna färger och bergrum i 3D.`
      : `Stockholm’s metro is known as the world’s longest art gallery. In Under Stockholm all ${stations.length} blue-line stations carry a guided wall plaque on the platform, while all 100 metro stations feature their own painted caves and colours in 3D.`,
    stats: [
      { label: isSv ? 'Konstplaketter' : 'Guided plaques', value: `${stations.length} (${isSv ? 'blå linjen' : 'blue line'})` },
      { label: isSv ? 'Målade stationer' : 'Themed stations', value: `${cat.metroCount} ${isSv ? 'tunnelbana' : 'metro'}` },
      { label: isSv ? 'Djupaste bergrum' : 'Deepest cave', value: `Västra skogen (${cat.deepest[0].rise} m)` },
      { label: isSv ? 'Pris' : 'Access', value: isSv ? 'Gratis i webbläsaren' : 'Free in browser' },
    ],
    ctas: [
      { href: '../?station=Kungstr%C3%A4dg%C3%A5rden', label: isSv ? 'Börja vid Kungsträdgården' : 'Start at Kungsträdgården', primary: true },
      { href: '../?station=T-Centralen', label: isSv ? 'Hoppa till T-Centralen' : 'Jump to T-Centralen' },
    ],
    speakableSelectors: ['.lead', '#art-stations p:first-of-type'],
    about: [
      { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
      { '@type': 'Thing', name: isSv ? 'Blå linjen' : 'Blue line', sameAs: WIKIDATA.blueLine },
      { '@type': 'SubwayStation', name: 'T-Centralen', sameAs: WIKIDATA.tCentralen },
      { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
    ],
    faq: ART_FAQ[lang],
    bodyHtml: `        <section id="art-stations" aria-labelledby="heading-art-list">
          <h2 id="heading-art-list">${isSv ? `Alla ${stations.length} stationer i konstvandringen` : `All ${stations.length} stations on the art walk`}</h2>
          <p>${
            isSv
              ? 'Gå fram till plaketten på perrongen och tryck <kbd>E</kbd> för att höra och läsa om stationens konst.'
              : 'Walk up to the wall plaque on any platform and press <kbd>E</kbd> to hear and read the story behind its art.'
          }</p>
          <ol class="guide-list">
${itemsHtml}
          </ol>
        </section>`,
    footerLinks: [
      { href: '../', label: isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
      { href: stationsRel, label: isSv ? 'Alla 153 stationer' : 'All 153 stations' },
      { href: commuterRel, label: isSv ? 'Pendeltåg' : 'Commuter trains' },
      { href: networkRel, label: isSv ? '3D-karta' : '3D map' },
      { href: driverRel, label: isSv ? 'Förarläge' : 'Driver mode' },
      { href: '../kymlinge/', label: 'Kymlinge' },
    ],
  });
}

function commuterMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const railLines = cat.lines.filter((l) => l.id === 'commuter' || l.id === 'gnesta');
  const sections = railLines
    .map((line) => {
      const heading = isSv ? line.nameSv : line.nameEn;
      const routeText = line.routes
        .map((r) => (isSv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`))
        .join(' | ');
      const items = line.stations
        .map((s) => {
          const depth = s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : envLabel(s, lang);
          return `- **${s.name}**: ${isSv ? 'Linje' : 'Route'} ${s.routes.join(', ')} · ${depth} · ${isSv ? 'Uppgångar' : 'Exits'}: ${s.exits}`;
        })
        .join('\n');
      return `## ${heading}\n\n${routeText}\n\n${items}`;
    })
    .join('\n\n');
  const faq = COMMUTER_FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  if (isSv) {
    return `# Stockholms pendeltåg i 3D | ${cat.railCount} stationer i Under Stockholm

> Åk SL:s pendeltåg i 3D direkt i webbläsaren: alla ${cat.railCount} stationer på linje 40, 41, 43 och 48 från Uppsala C, Märsta och Bålsta till Södertälje, Gnesta och Nynäshamn. X60-tåg under kontaktledning, Citybanans inglasade perronger vid Stockholm City och Odenplan samt SL:s avgångar i realtid.

- Kliv ner till Stockholm City: ${base}?station=Stockholm%20City
- Hoppa till Stockholm Odenplan: ${base}?station=Stockholm%20Odenplan
- Alla 153 stationer (tunnelbana + pendeltåg): ${base}stationer/
- Engelsk version: ${base}en/commuter-trains/

${sections}

## Vanliga frågor

${faq}
`;
  }
  return `# Stockholm Commuter Trains (Pendeltåg) | Under Stockholm

> Ride SL's commuter trains in 3D directly in your browser: all ${cat.railCount} stations on routes 40, 41, 43 and 48 from Uppsala C, Märsta and Bålsta to Södertälje, Gnesta and Nynäshamn. SL X60 trains under an overhead catenary, Citybanan's platform-screen halls at Stockholm City and Odenplan, and live SL departures.

- Start at Stockholm City: ${base}en/?station=Stockholm%20City
- Start at Stockholm Odenplan: ${base}en/?station=Stockholm%20Odenplan
- All 153 stations (metro + commuter rail): ${base}en/stations/
- Swedish version: ${base}pendeltag/

${sections}

## Frequently asked questions

${faq}
`;
}

function commuterHtml(base: string, lang: Lang, lastMod: string, landingOnly: boolean): string {
  const cat = stationCatalog();
  const isSv = lang === 'sv';
  const railLines = cat.lines.filter((l) => l.id === 'commuter' || l.id === 'gnesta');
  const stationsRel = isSv ? '../stationer/' : '../stations/';
  const artRel = isSv ? '../konst/' : '../art-walk/';
  const networkRel = isSv ? '../natet/' : '../network/';
  const driverRel = isSv ? '../forarlage/' : '../driver-mode/';

  const seenIds = new Set<string>();
  const lineSections = railLines
    .map((line) => {
      const heading = isSv ? line.nameSv : line.nameEn;
      const routeText = line.routes
        .map((r) => (isSv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`))
        .join(' · ');
      const rows = line.stations
        .map((s) => {
          const primary = !seenIds.has(s.slug);
          seenIds.add(s.slug);
          const idAttr = primary ? ` id="${s.slug}"` : '';
          const meta = [
            isSv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
            envLabel(s, lang),
            s.rise !== null ? (isSv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
            isSv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
          ]
            .filter(Boolean)
            .join(' · ');
          const playLink = landingOnly
            ? ''
            : `<a class="guide-play" href="../?station=${encodeURIComponent(s.name)}">${isSv ? 'Besök i spelet' : 'Visit in game'}</a>`;
          return `            <li class="guide-row"${idAttr}>
              <div class="guide-head">
                <h3>${escapeHtml(s.name)}</h3>
                ${playLink}
              </div>
              <p class="guide-meta">${escapeHtml(meta)}</p>
              <p class="guide-meta">${isSv ? 'Uppgångar' : 'Exits'}: ${escapeHtml(s.exits)}</p>
            </li>`;
        })
        .join('\n');
      return `        <section class="accent-commuter" id="rail-${line.id}" aria-labelledby="heading-rail-${line.id}">
          <h2 id="heading-rail-${line.id}">${escapeHtml(heading)} (${line.stations.length})</h2>
          <p class="guide-meta">${escapeHtml(routeText)}</p>
          <ol class="guide-list">
${rows}
          </ol>
        </section>`;
    })
    .join('\n');

  return renderGuidePage({
    base,
    lang,
    lastMod,
    landingOnly,
    svSlug: 'pendeltag/',
    enSlug: 'en/commuter-trains/',
    breadcrumbName: isSv ? 'Stockholms pendeltåg' : 'Stockholm commuter trains',
    title: isSv
      ? 'Stockholms pendeltåg i 3D | 54 stationer i Under Stockholm'
      : 'Stockholm Commuter Trains (Pendeltåg) | Under Stockholm',
    description: isSv
      ? 'Åk X60-pendeltåg i 3D i webbläsaren: alla 54 SL-stationer på linje 40, 41, 43 och 48 från Uppsala och Bålsta till Gnesta och Nynäshamn i realtid.'
      : 'Ride SL X60 commuter trains (pendeltåg) in 3D in your browser: all 54 stations on routes 40, 41, 43 and 48 from Uppsala and Bålsta to Gnesta and Nynäshamn.',
    imgAlt: isSv
      ? 'Under Stockholm: Stockholms pendeltåg i 3D med alla 54 stationer och X60-tåg i realtid.'
      : 'Under Stockholm: Stockholm commuter trains in 3D with all 54 stations and live X60 trains.',
    h1: isSv ? 'Stockholms pendeltåg i Under Stockholm' : 'Stockholm Commuter Trains in Under Stockholm',
    lead: isSv
      ? `Hela SL:s pendeltågsnät rullar i 3D direkt i webbläsaren: alla ${cat.railCount} stationer på linje 40, 41, 43 och 48, X60-tåg under kontaktledning, Citybanans underjordiska stationer med plattformsdörrar och gångar direkt in i tunnelbanan.`
      : `Stockholm’s entire commuter rail network runs in 3D right in your browser: all ${cat.railCount} pendeltåg stations on routes 40, 41, 43 and 48, SL X60 trains under the overhead line, Citybanan’s underground platform-screen halls and direct walkways into the metro.`,
    stats: [
      { label: isSv ? 'Stationer' : 'Stations', value: `${cat.railCount} (${isSv ? '4 under jord' : '4 underground'})` },
      { label: isSv ? 'Linjer' : 'Routes', value: '40, 41, 43, 48' },
      { label: isSv ? 'Tågtyp' : 'Rolling stock', value: 'SL X60' },
      { label: isSv ? 'Realtid' : 'Live data', value: 'Trafiklab GTFS' },
    ],
    ctas: [
      { href: '../?station=Stockholm%20City', label: isSv ? 'Kliv ner till Stockholm City' : 'Enter Stockholm City', primary: true },
      { href: '../?station=Stockholm%20Odenplan', label: isSv ? 'Besök Stockholm Odenplan' : 'Visit Stockholm Odenplan' },
    ],
    speakableSelectors: ['.lead', '#citybanan p:first-of-type'],
    about: [
      { '@type': 'Thing', name: isSv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail },
      { '@type': 'Thing', name: 'SL X60', sameAs: WIKIDATA.x60 },
      { '@type': 'Thing', name: isSv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
      { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
    ],
    faq: COMMUTER_FAQ[lang],
    bodyHtml: `        <section class="accent-commuter" id="citybanan" aria-labelledby="heading-citybanan">
          <h2 id="heading-citybanan">${isSv ? 'Citybanan, X60 och gator från OpenStreetMap' : 'Citybanan, X60 trains and OpenStreetMap streets'}</h2>
          <p>${
            isSv
              ? 'Fyra pendeltågsstationer ligger under jord i spelet: Citybanans Stockholm City och Stockholm Odenplan med glasväggar längs spåren, Stockholms södra under Södermalm och Arlanda C 16 meter under terminalerna. Övriga 50 stationer ligger utomhus med egna skärmtak och hus och gator byggda av OpenStreetMap.'
              : 'Four commuter stations sit underground in the game: Citybanan’s Stockholm City and Stockholm Odenplan with glass platform screen doors, Stockholms södra beneath Södermalm and Arlanda C 16 m under the airport terminals. The other 50 lie in the open air with their own canopies and OpenStreetMap surroundings.'
          }</p>
          <p>${
            isSv
              ? 'X60-tågen går under kontaktledning i högre fart än tunnelbanan och följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional. Gångtunnlar kopplar ihop Stockholm City med T-Centralen och Stockholm Odenplan med gröna linjen.'
              : 'X60 trains run under an overhead catenary at higher line speed than the metro and follow live SL departures via Trafiklab GTFS Regional. Underground passages connect Stockholm City to T-Centralen and Stockholm Odenplan to the green metro line.'
          }</p>
        </section>
${lineSections}`,
    footerLinks: [
      { href: '../', label: isSv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
      { href: stationsRel, label: isSv ? 'Alla 153 stationer' : 'All 153 stations' },
      { href: artRel, label: isSv ? 'Konstvandring' : 'Art walk' },
      { href: networkRel, label: isSv ? '3D-karta' : '3D map' },
      { href: driverRel, label: isSv ? 'Förarläge' : 'Driver mode' },
      { href: '../kymlinge/', label: 'Kymlinge' },
    ],
  });
}

export interface GeneratedFile {
  type: string;
  body: () => string;
}

/** Builds all SEO, AI discovery, Markdown mirror, manifest and static guide assets for Vite. */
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
    'kymlinge/index.md': { type: 'text/markdown; charset=utf-8', body: () => kymlingeMarkdown(base(), 'sv') },
    'en/kymlinge/index.md': { type: 'text/markdown; charset=utf-8', body: () => kymlingeMarkdown(base(), 'en') },
    'natet/index.md': { type: 'text/markdown; charset=utf-8', body: () => networkMarkdown(base(), 'sv') },
    'en/network/index.md': { type: 'text/markdown; charset=utf-8', body: () => networkMarkdown(base(), 'en') },
    'forarlage/index.md': { type: 'text/markdown; charset=utf-8', body: () => driverMarkdown(base(), 'sv') },
    'en/driver-mode/index.md': { type: 'text/markdown; charset=utf-8', body: () => driverMarkdown(base(), 'en') },
    'konst/index.md': { type: 'text/markdown; charset=utf-8', body: () => artMarkdown(base(), 'sv') },
    'en/art-walk/index.md': { type: 'text/markdown; charset=utf-8', body: () => artMarkdown(base(), 'en') },
    'pendeltag/index.md': { type: 'text/markdown; charset=utf-8', body: () => commuterMarkdown(base(), 'sv') },
    'en/commuter-trains/index.md': { type: 'text/markdown; charset=utf-8', body: () => commuterMarkdown(base(), 'en') },
    'stationer/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'sv', lastMod, landingOnly) },
    'en/stations/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'en', lastMod, landingOnly) },
    'kymlinge/index.html': { type: 'text/html; charset=utf-8', body: () => kymlingeHtml(base(), 'sv', lastMod, landingOnly) },
    'en/kymlinge/index.html': { type: 'text/html; charset=utf-8', body: () => kymlingeHtml(base(), 'en', lastMod, landingOnly) },
    'natet/index.html': { type: 'text/html; charset=utf-8', body: () => networkHtml(base(), 'sv', lastMod, landingOnly) },
    'en/network/index.html': { type: 'text/html; charset=utf-8', body: () => networkHtml(base(), 'en', lastMod, landingOnly) },
    'forarlage/index.html': { type: 'text/html; charset=utf-8', body: () => driverHtml(base(), 'sv', lastMod, landingOnly) },
    'en/driver-mode/index.html': { type: 'text/html; charset=utf-8', body: () => driverHtml(base(), 'en', lastMod, landingOnly) },
    'konst/index.html': { type: 'text/html; charset=utf-8', body: () => artHtml(base(), 'sv', lastMod, landingOnly) },
    'en/art-walk/index.html': { type: 'text/html; charset=utf-8', body: () => artHtml(base(), 'en', lastMod, landingOnly) },
    'pendeltag/index.html': { type: 'text/html; charset=utf-8', body: () => commuterHtml(base(), 'sv', lastMod, landingOnly) },
    'en/commuter-trains/index.html': { type: 'text/html; charset=utf-8', body: () => commuterHtml(base(), 'en', lastMod, landingOnly) },
    'en/manifest.webmanifest': { type: 'application/manifest+json; charset=utf-8', body: () => enManifest() },
  };
}
