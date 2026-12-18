// Single source of truth for search engine and AI discoverability files emitted at build time and served in dev:
// robots.txt, sitemap.xml, llms.txt, llms-full.txt, Markdown mirrors, English web app manifest, station directory
// (`/stationer/`, `/en/stations/`) and five bilingual guides. Every station fact is derived from `NETWORK`.

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import type { LineSummary, NetworkCatalog, StationSummary } from './station-data.ts';

export type { LineSummary, NetworkCatalog, StationSummary };
export type Lang = 'sv' | 'en';
export interface FaqItem { q: string; a: string }
export interface GeneratedFile { type: string; body: () => string }

type LineId = 'blue' | 'red' | 'green' | 'commuter' | 'gnesta' | 'tram';
type L<T = string> = Record<Lang, T>;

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
  tvarbanan: 'https://www.wikidata.org/wiki/Q1760190',
  line30: 'https://www.wikidata.org/wiki/Q119890957',
  line31: 'https://www.wikidata.org/wiki/Q119891049',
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
    { q: 'Är Under Stockholm gratis och kräver det något konto?', a: 'Ja. Spelet är helt gratis, kräver varken konto eller installation och körs direkt i webbläsaren på dator, mobil och surfplatta. Du kan lägga sidan på hemskärmen för helskärmsläge.' },
    { q: 'Vilka linjer och stationer finns i Under Stockholm?', a: 'Hela Stockholms tunnelbana finns med: blå linjen (10, 11), röda linjen (13, 14) och gröna linjen (17, 18, 19). Det omfattar alla 100 ordinarie SL-stationer samt spökstationen Kymlinge som aldrig öppnade. Dessutom finns pendeltåget med alla 54 stationer på linje 40, 41, 43 och 48, från Uppsala, Märsta och Bålsta till Södertälje, Gnesta och Nynäshamn. Tvärbanan finns också med: 28 hållplatser på linje 30 och 31, från Sickla till Solna station och Bromma flygplats.' },
    { q: 'Följer tågen i spelet SL:s riktiga tunnelbana i realtid?', a: 'Ja. På tunnelbanans tre linjer och pendeltåget drivs tågen av SL:s verkliga avgångar via Trafiklabs öppna GTFS Regional-data. Om flödet saknas för en linje tar spelets egen gemensamma tidtabell över automatiskt. Spelet är ett oberoende projekt och inte kopplat till SL.' },
    { q: 'Kan man köra tunnelbanetåg själv i spelet?', a: 'Ja. Tryck K eller välj förarläge i pausmenyn för att kliva in i förarhytten på ett övningståg (C20) med körkontroll, ATC-bromskurva, dörrstyrning och poäng för hur exakt du stannar vid stopptavlan.' },
    { q: 'Finns Silverpilen och spökstationen Kymlinge med?', a: 'Ja. Silverpilen rullar förbi en gång i timmen mot den oöppnade stationen Kymlinge mellan Hallonbergen och Kista. Där finns även ledtrådar om tåget och en spökvandring med nattvakten från 1977.' },
    { q: 'Vad är Se hela nätet och Ett liv på blå linjen?', a: 'Se hela nätet visar tunnelbanans tre linjer och pendeltåget i 3D på deras riktiga djup under Stockholm med alla tåg i realtid och möjlighet att hoppa direkt ner på valfri station. Ett liv på blå linjen är en tre minuter lång resa från Kungsträdgården till Akalla där varje station motsvarar åren från 1975 till 2050.' },
  ],
  en: [
    { q: 'Is Under Stockholm free and does it require an account?', a: 'Yes. The game is completely free, needs no account or download, and runs directly in the browser on desktop, mobile and tablet. You can add it to your home screen to launch full screen.' },
    { q: 'Which Stockholm metro lines and stations are included?', a: 'The entire Stockholm metro network is included: the blue line (10, 11), red line (13, 14) and green line (17, 18, 19). That covers all 100 active SL stations plus Kymlinge, the ghost station that never opened. The commuter trains are in too: all 54 stations on routes 40, 41, 43 and 48, from Uppsala, Märsta and Bålsta to Södertälje, Gnesta and Nynäshamn. Tvärbanan, the light rail, is in too: 28 stops on lines 30 and 31, from Sickla to Solna station and Bromma airport.' },
    { q: 'Do the trains follow SL’s real-time Stockholm metro?', a: 'Yes. Across the three metro lines and the commuter trains, trains follow live Stockholm departures from Trafiklab’s open GTFS Regional feed. Whenever live data is unavailable for a line, the game’s shared timetable takes over automatically. This is an independent project not affiliated with SL.' },
    { q: 'Can you drive a Stockholm metro train in the game?', a: 'Yes. Press K or choose driver mode from the pause menu to drive a practice C20 train from the cab with a master controller, ATC braking curve, door controls and a score for stopping at each platform’s stop board.' },
    { q: 'Are Silverpilen and the Kymlinge ghost station in the game?', a: 'Yes. Silverpilen, the silver ghost train, runs once an hour toward the unopened station Kymlinge between Hallonbergen and Kista. You can also uncover clues about the train and walk the 1977 night watchman’s round at Kymlinge.' },
    { q: 'What are the 3D network view and A life on the blue line?', a: 'See the whole network renders the three metro lines and the commuter trains in 3D at their real depths beneath Stockholm with live trains and one-click diving onto any platform. A life on the blue line is a three-minute ride from Kungsträdgården to Akalla where each station spans the years from 1975 to 2050.' },
  ],
};

export const KYMLINGE_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Var ligger spökstationen Kymlinge och varför öppnade den aldrig?', a: 'Kymlinge ligger på blå linjen (linje 11) mellan Hallonbergen och Kista i Sundbyberg. Stationen göts i rå betong på 1970-talet för en planerad stadsdel som aldrig byggdes, så tågen har alltid passerat rakt förbi.' },
    { q: 'Hur kommer man till Kymlinge i Under Stockholm?', a: 'Kliv ombord på Silverpilen, som rullar ljudlöst västerut på blå linjen mot Akalla en gång i timmen och stannar vid Kymlinge i 32 sekunder, eller följ tunneln till fots förbi vändspåret.' },
    { q: 'Vad händer om man stannar kvar på Silverpilen och vad är spökvandringen?', a: 'Stannar du kvar på Silverpilen när tåget lämnar Kymlinge vaknar du på Kungsträdgården klockan 05.00. På perrongen vid Kymlinge står dessutom en lykta vid den stannade klockan (03.47) som startar nattvaktens fem stopp från 1977 tills klockan börjar gå igen.' },
  ],
  en: [
    { q: 'Where is the Kymlinge ghost station and why did it never open?', a: 'Kymlinge sits on Stockholm’s blue metro line (route 11) between Hallonbergen and Kista in Sundbyberg. Built in raw concrete in the 1970s for a planned district that was never constructed, trains have always passed straight through.' },
    { q: 'How do you reach Kymlinge in Under Stockholm?', a: 'Board Silverpilen, the silver ghost train that glides silently west on blue line route 11 once an hour and stops at Kymlinge for 32 seconds, or walk through the dark tunnel past the turnback cavern.' },
    { q: 'What happens if you stay aboard Silverpilen and what is the ghost walk?', a: 'Staying on Silverpilen past Kymlinge wakes you at Kungsträdgården at 05:00. On Kymlinge’s platform, a lantern by the clock stopped at 03.47 starts the 1977 night watchman’s five-stop walk until the clock runs again.' },
  ],
};

export const NETWORK_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Visar 3D-kartan SL:s riktiga tåg i realtid?', a: 'Ja. Som standard drivs tågpunkterna på tunnelbanans tre linjer och pendeltåget av SL:s verkliga avgångar via Trafiklab GTFS Regional. Om du drar i tidskontrollen eller om ett realtidsflöde saknas tar spelets egen gemensamma tidtabell över automatiskt.' },
    { q: 'Vad är skillnaden mot en vanlig 2D-karta över Stockholms tunnelbana?', a: 'Varje linje ligger som ett lysande rör på sitt verkliga djup under Stockholms terräng från Copernicus DEM och byggnader från OpenStreetMap. Med ett reglage kan du morfa steglöst mellan riktig geografi och den schematiska SL-kartan, och slå av eller på genomskärningen i marken.' },
    { q: 'Hur hoppar man ner på en station eller sparar en långtidsexponering?', a: 'Klicka på vilken station som helst i 3D-vyn för att dyka direkt ner på perrongen i förstapersonsspelet. Med Dagens exponering kan du rita hela dygnets tågrörelser som en utskriftsklar bild i A2-upplösning för valfritt datum.' },
  ],
  en: [
    { q: 'Does the 3D map show real-time SL trains?', a: 'Yes. By default the glowing train points across the three metro lines and the commuter trains follow live Stockholm departures via Trafiklab GTFS Regional. Whenever you scrub the clock or a live feed is unavailable, the game’s shared timetable takes over seamlessly.' },
    { q: 'How is it different from a standard 2D Stockholm metro map?', a: 'Each line is rendered as a glowing tube at its real depth beneath Stockholm’s Copernicus DEM terrain and OpenStreetMap buildings. A slider morphs smoothly between true geography and the schematic SL line map, and a cutaway notch reveals how deep stations sit underground.' },
    { q: 'How do you dive onto a platform or save a long-exposure poster?', a: 'Click any station in the 3D view to drop straight onto its platform in the first-person game. The day-exposure button renders every train run of any chosen date into a downloadable A2-resolution poster.' },
  ],
};

export const DRIVER_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Hur startar man förarläget i Under Stockholm?', a: 'Gå in i spelet på valfri station och tryck K på tangentbordet, eller välj förarläge i pausmenyn. Den ordinarie trafiken kliver åt sidan så att du får köra ett C20-övningståg längs linjen från förarhytten.' },
    { q: 'Fungerar förarläget med tangentbord, handkontroll och mobil?', a: 'Ja. På dator styr du körkontrollen med W/S eller piltangenterna, öppnar dörrar med E, drar nödbroms med Mellanslag och lämnar hytten med Q. Handkontroll använder triggers eller styrkors, X/A för dörrar och B för nödbroms, och på mobil finns knappar på skärmen.' },
    { q: 'Hur räknas poängen vid stopptavlan och hur fungerar ATC?', a: 'En automatisk ATC-bromskurva (0,85 m/s²) räknar ut hur fort du får köra in mot varje stopptavla från maxhastigheten 80 km/h. Stannar du nosen under 0,5 m från tavlan får du 100 poäng, under 2 m ger 80 poäng, under 5 m ger 50 poäng, för kort stopp ger 15 och mer än 5 m förbi ger 0.' },
  ],
  en: [
    { q: 'How do you start driver mode in Under Stockholm?', a: 'Enter the game at any station and press K on your keyboard, or pick driver mode from the pause menu. Regular service steps aside so you can drive a practice C20 metro train from the cab.' },
    { q: 'Does driver mode work with keyboard, gamepad and mobile?', a: 'Yes. On desktop use W/S or arrow keys for the master controller, E for doors, Space for the emergency brake and Q to leave the cab. Gamepads use triggers or the d-pad, X/A for doors and B for emergency brake, and mobile devices show on-screen controls.' },
    { q: 'How do stop-board scoring and the ATC braking curve work?', a: 'An automatic ATC approach curve (0.85 m/s²) calculates the safe speed down from the 80 km/h line limit toward each platform’s stop board. Stopping within 0.5 m earns 100 points, within 2 m earns 80, within 5 m earns 50, stopping more than 5 m short earns 15 and overshooting past 5 m scores 0.' },
  ],
};

export const ART_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Hur många stationer ingår i konstvandringen i Under Stockholm?', a: 'Den guidade konstvandringen omfattar alla 20 stationer längs blå linjen, från Kungsträdgården och T-Centralen ut till Akalla och Hjulsta. Utöver konstplaketterna har samtliga 100 tunnelbanestationer i spelet sina egna målningar, färger och skulpturer.' },
    { q: 'Hur startar man konstvandringen inne i spelet?', a: 'På perrongen vid varje blålinjestation finns en väggplakett om stationens konst. Gå fram och tryck E (eller använd-knappen på mobil) för att läsa och höra berättelsen om konsten och bocka av stationen i upptäcktsboken.' },
    { q: 'Är konsten i spelet exakta kopior av verkliga konstverk?', a: 'Nej. Varje station är en stiliserad, procedurgenererad tolkning inspirerad av färger, bergväggar och välkända motiv från Stockholms tunnelbana.' },
  ],
  en: [
    { q: 'How many stations are part of the art walk in Under Stockholm?', a: 'The guided art walk covers all 20 stations on the blue line, from Kungsträdgården and T-Centralen out to Akalla and Hjulsta. Beyond the plaques, all 100 metro stations in the game have their own painted vaults, colours and platform art.' },
    { q: 'How do you trigger the art walk inside the game?', a: 'Walk up to the wall plaque on any blue-line platform and press E (or the Use button on touch devices) to hear and read the story behind the station’s art and log it in your discovery book.' },
    { q: 'Are the artworks exact replicas of the real metro installations?', a: 'No. Every station is a stylized, procedurally generated interpretation inspired by the colours, rock caves and signature motifs of Stockholm’s metro.' },
  ],
};

export const COMMUTER_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Vilka pendeltågslinjer och stationer finns i Under Stockholm?', a: 'Alla 54 ordinarie SL-pendeltågsstationer finns med på linje 40 (Uppsala C till Södertälje centrum via Arlanda C), linje 41 (Märsta till Södertälje centrum), linje 43 (Bålsta till Nynäshamn) och linje 48 (Södertälje centrum till Gnesta).' },
    { q: 'Vilka tåg rullar på pendeltåget och följer de realtid?', a: 'Pendeltåget körs med X60-tåg under kontaktledning i högre linjehastighet än tunnelbanan och följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional, med spelets egen tidtabell som reserv.' },
    { q: 'Hur byter man mellan tunnelbanan och pendeltåget i spelet?', a: 'Du kan gå genom gångarna mellan T-Centralen och Stockholm City, mellan Odenplans gröna linje och pendeltågsstationen Stockholm Odenplan, samt byta vid Farsta strand.' },
  ],
  en: [
    { q: 'Which Stockholm commuter rail lines and stations are included?', a: 'All 54 active SL pendeltåg stations are included across route 40 (Uppsala C to Södertälje centrum via Arlanda C), route 41 (Märsta to Södertälje centrum), route 43 (Bålsta to Nynäshamn) and route 48 (Södertälje centrum to Gnesta).' },
    { q: 'What rolling stock runs on the commuter lines and is it live?', a: 'Commuter routes run SL X60 trains under an overhead catenary at higher line speed than the metro, driven by live SL departures via Trafiklab GTFS Regional with an automatic shared timetable fallback.' },
    { q: 'How do you transfer between the metro and commuter trains in the game?', a: 'Walk directly through the underground passages linking T-Centralen with Stockholm City and Odenplan’s green line with Stockholm Odenplan, or change at Farsta strand.' },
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

export function slugify(name: string): string {
  return name.toLowerCase().replaceAll('å', 'a').replaceAll('ä', 'a').replaceAll('ö', 'o').replaceAll('é', 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const escapeHtml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const escapeXml = (s: string) => escapeHtml(s).replaceAll("'", '&apos;');
const formatNum = (n: number, lang: Lang) => n.toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-US').replace(/\u00a0/g, ' ');
const LINE_NAME: Record<Lang, Record<LineId, string>> = {
  sv: { blue: 'Blå linjen', red: 'Röda linjen', green: 'Gröna linjen', commuter: 'Pendeltåg', gnesta: 'Pendeltåg', tram: 'Tvärbanan' },
  en: { blue: 'Blue line', red: 'Red line', green: 'Green line', commuter: 'Commuter trains', gnesta: 'Commuter trains', tram: 'Tvärbanan' },
};

let cachedCatalog: NetworkCatalog | null = null;
export function stationCatalog(): NetworkCatalog {
  if (cachedCatalog) return cachedCatalog;
  cachedCatalog = JSON.parse(execFileSync('bun', [join(import.meta.dirname, 'station-data.ts')], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })) as NetworkCatalog;
  return cachedCatalog;
}

export const TRAM_FAQ: Record<Lang, readonly FaqItem[]> = {
  sv: [
    { q: 'Vilka hållplatser på Tvärbanan finns med?', a: 'Alla 28 på linje 30 (Sickla till Solna station) och linje 31 (Alviks strand till Bromma flygplats). Grenen mot Kista och Helenelund byggs fortfarande och är inte med.' },
    { q: 'Hur byter man mellan tunnelbanan och Tvärbanan?', a: 'Gå ut genom spärrarna och följ skylten med spårvagnen. Gångvägar finns i Gullmarsplan, Globen, Liljeholmen, Alvik, Sundbybergs centrum och Solna centrum, och från pendeltåget i Årstaberg, Sundbyberg och Solna.' },
    { q: 'Kan man köra spårvagnen själv?', a: 'Ja, med K. Den bromsar hårdare än tunnelbanan, plattformarna är korta och på gatan är högsta farten 30 km/h.' },
  ],
  en: [
    { q: 'Which Tvärbanan stops are included?', a: 'All 28 active stops on line 30 (Sickla to Solna station) and line 31 (Alviks strand to Bromma flygplats). The Kista and Helenelund extension is still under construction and not included.' },
    { q: 'How do you transfer between the metro and Tvärbanan?', a: 'Exit through the ticket gates and follow the tram sign. Direct walkways connect the metro at Gullmarsplan, Globen, Liljeholmen, Alvik, Sundbybergs centrum and Solna centrum, and commuter trains at Årstaberg, Sundbyberg and Solna.' },
    { q: 'Can you drive the tram yourself?', a: 'Yes, press K while on Tvärbanan. It brakes harder than the metro, the platforms are shorter and street-running stretches are limited to 30 km/h.' },
  ],
};

function envLabel(s: StationSummary, lang: Lang): string {
  if (isTram(s.lineId)) return lang === 'sv' ? 'Spårvagnshållplats' : 'Tram stop';
  if (s.city) return lang === 'sv' ? 'Utomhus vid vattnet' : 'Open air by the water';
  if (s.open) return lang === 'sv' ? 'Utomhusstation' : 'Open-air station';
  if (s.architecture === 'tiles') return lang === 'sv' ? 'Kaklad underjordsstation' : 'Tiled underground station';
  return lang === 'sv' ? 'Bergrumsstation' : 'Rock-cave station';
}

const isRail = (id: LineId) => id === 'commuter' || id === 'gnesta';
const isTram = (id: LineId) => id === 'tram';

/** Shared Organization / Person / WebSite JSON-LD graph nodes. */
function baseGraph(base: string) {
  return [
    { '@type': 'WebSite', '@id': `${base}#website`, url: base, name: SITE_META.name, inLanguage: ['sv', 'en'], publisher: { '@id': `${base}#publisher` } },
    { '@type': 'Organization', '@id': `${base}#publisher`, name: SITE_META.publisherName, legalName: SITE_META.publisherLegalName, taxID: SITE_META.publisherTaxId, address: { '@type': 'PostalAddress', addressLocality: 'Stockholm', addressCountry: 'SE' }, email: SITE_META.contactEmail, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SITE_META.contactEmail, availableLanguage: ['sv', 'en'] }, url: SITE_META.publisherUrl, sameAs: [SITE_META.publisherUrl, SITE_META.repoUrl], founder: { '@id': `${base}#author` } },
    { '@type': 'Person', '@id': `${base}#author`, name: SITE_META.authorName, url: SITE_META.authorUrl, sameAs: [SITE_META.authorUrl, SITE_META.authorGithub], worksFor: { '@id': `${base}#publisher` } },
  ];
}

const SHARED_CSS = `
      :root { --bg: #050608; --ink: #eef2f8; --muted: #a9b4c4; --rule: rgba(255, 255, 255, 0.14); --blue: #1c63c4; --red: #d7263d; --green: #2e8b57; --commuter: #f266a6; --tram: #e08100; --amber: #ffb444; --font: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color-scheme: dark; }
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
      .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px 20px; margin: 0 0 28px; padding: 14px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
      .stats dt { font-size: 0.85rem; color: var(--muted); }
      .stats dd { margin: 2px 0 0; font-size: 1.1rem; font-weight: 700; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 0 0 36px; }
      .cta, .cta-secondary { display: inline-block; padding: 12px 20px; border-radius: 8px; font-weight: 600; text-decoration: none; }
      .cta { background: var(--blue); color: #fff; }
      .cta:hover { background: #2371db; }
      .cta-secondary { border: 1px solid rgba(255, 255, 255, 0.28); color: var(--ink); }
      .cta-secondary:hover { border-color: var(--ink); }
      .jump { display: flex; flex-wrap: wrap; gap: 10px 20px; margin: 0 0 36px; padding: 0; list-style: none; font-weight: 600; }
      section { margin-top: 34px; }
      h2 { margin: 0 0 10px; padding-left: 12px; border-left: 4px solid var(--blue); font-size: 1.3rem; }
      .line-red h2 { border-left-color: var(--red); }
      .line-green h2 { border-left-color: var(--green); }
      .line-commuter h2, .line-gnesta h2, .accent-commuter h2 { border-left-color: var(--commuter); }
      .line-tram h2, .accent-tram h2 { border-left-color: var(--tram); }
      .line-ghost h2 { border-left-color: var(--muted); }
      .line-count { font-weight: 400; color: var(--muted); font-size: 0.95rem; }
      .line-routes { margin: 0 0 16px; color: var(--muted); font-size: 0.94rem; }
      p { margin: 0 0 14px; max-width: 64ch; }
      ul { margin: 0 0 16px; padding-left: 20px; max-width: 64ch; }
      li { margin-bottom: 8px; }
      .guide-list, .st-list { list-style: none; margin: 14px 0 0; padding: 0; max-width: none; border-top: 1px solid var(--rule); }
      .guide-row, .st-row { margin: 0; padding: 13px 0; border-bottom: 1px solid var(--rule); }
      .guide-head, .st-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
      .guide-head h3, .st-head h3 { margin: 0; font-size: 1.04rem; }
      .st-ref { text-decoration: none; }
      .st-ref:hover { text-decoration: underline; }
      .guide-play, .st-play { font-size: 0.9rem; font-weight: 600; white-space: nowrap; }
      .guide-meta, .st-meta, .st-exits { margin: 4px 0 0; font-size: 0.9rem; color: var(--muted); max-width: none; }
      .guide-note, .st-art { margin: 6px 0 0; font-size: 0.94rem; color: var(--ink); max-width: 64ch; }
      kbd { display: inline-block; padding: 0.05em 0.42em; border: 1px solid rgba(255, 255, 255, 0.28); border-bottom-width: 2px; border-radius: 5px; font: 600 0.85em/1.4 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; background: rgba(255, 255, 255, 0.06); }
      .faq-item { border-top: 1px solid var(--rule); padding: 12px 0; }
      .faq-item:last-of-type { border-bottom: 1px solid var(--rule); }
      .faq-item summary { cursor: pointer; font-weight: 600; }
      .faq-item p { margin: 10px 0 2px; color: var(--muted); }
      .foot { margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 0.88rem; }
      .foot p { margin: 6px 0; max-width: none; }`;

function renderPageShell(opts: {
  base: string;
  lang: Lang;
  svSlug: string;
  enSlug: string;
  title: string;
  description: string;
  imgAlt: string;
  jsonLd: unknown;
  mainHtml: string;
  footerLinks: ReadonlyArray<{ href: string; label: string }>;
}): string {
  const { base, lang, svSlug, enSlug, title, description, imgAlt, jsonLd, mainHtml, footerLinks } = opts;
  const isSv = lang === 'sv';
  const pageUrl = `${base}${isSv ? svSlug : enSlug}`;
  const svUrl = `${base}${svSlug}`;
  const enUrl = `${base}${enSlug}`;
  const rootPrefix = isSv ? '../' : '../../';
  const ogImg = `${base}${isSv ? 'og-sv.jpg' : 'og-en.jpg'}`;
  const footNav = footerLinks.map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`).join(' · ');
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
    <link rel="alternate" type="text/markdown" href="${escapeHtml(`${pageUrl}index.md`)}" title="${escapeHtml(title)} (Markdown)" />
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
    <meta property="og:image:alt" content="${escapeHtml(imgAlt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImg)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(imgAlt)}" />
    <meta name="theme-color" content="#050608" />
    <link rel="icon" href="${rootPrefix}favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${rootPrefix}apple-touch-icon.png" />
    <link rel="manifest" href="../manifest.webmanifest" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <style>${SHARED_CSS}
    </style>
  </head>
  <body>
    <a class="skip-link" href="#main-content">${isSv ? 'Hoppa till innehållet' : 'Skip to content'}</a>
    <div class="wrap">
      <header class="topbar">
        <a href="../">${isSv ? '← Tillbaka till Under Stockholm' : '← Back to Under Stockholm'}</a>
        <a href="${isSv ? `../${enSlug}` : `../../${svSlug}`}" hreflang="${isSv ? 'en' : 'sv'}" lang="${isSv ? 'en' : 'sv'}">${isSv ? 'English' : 'Svenska'}</a>
      </header>
      <main id="main-content" tabindex="-1">
        <a class="sign" href="../" translate="no">Under Stockholm</a>
${mainHtml}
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

interface GuideSection {
  id: string;
  heading: string;
  accent?: 'commuter' | 'tram';
  paragraphs?: string[];
  bullets?: Array<{ lead?: string; text: string }>;
  extraHtml?: string;
  extraMd?: string;
}

interface GuideSpec {
  id: string;
  svSlug: string;
  enSlug: string;
  llmsSummary: L;
  llmsMdNote: L;
  sitemapTitle: L;
  sitemapCaption: L;
  faq: Record<Lang, readonly FaqItem[]>;
  build(cat: NetworkCatalog, lang: Lang): {
    breadcrumb: string;
    title: string;
    description: string;
    imgAlt: string;
    h1: string;
    lead: string;
    stats: Array<{ label: string; value: string }>;
    ctas: Array<{ href: string; label: string; primary?: boolean }>;
    sections: GuideSection[];
    about: Array<Record<string, string>>;
  };
}

const ALL_GUIDES: readonly GuideSpec[] = [
  {
    id: 'kymlinge',
    svSlug: 'kymlinge/',
    enSlug: 'en/kymlinge/',
    llmsSummary: {
      sv: 'Swedish guide to the unopened ghost station Kymlinge, Silverpilen and the 1977 night watchman\'s walk in Under Stockholm',
      en: 'Guide to Stockholm\'s unopened ghost station Kymlinge, Silverpilen\'s hourly run, the 1977 night watchman\'s walk and how to visit in the game',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to Kymlinge and Silverpilen', en: 'Clean Markdown guide to Kymlinge and Silverpilen' },
    sitemapTitle: { sv: 'Kymlinge och Silverpilen i Under Stockholm', en: 'Kymlinge and Silverpilen in Under Stockholm' },
    sitemapCaption: {
      sv: 'Blå linjen i spelet Under Stockholm, där spöktåget Silverpilen rullar mot den oöppnade stationen Kymlinge.',
      en: 'The blue line in Under Stockholm, where the silver ghost train Silverpilen runs toward the unopened station Kymlinge.',
    },
    faq: KYMLINGE_FAQ,
    build(_cat, lang) {
      const sv = lang === 'sv';
      return {
        breadcrumb: sv ? 'Kymlinge och Silverpilen' : 'Kymlinge and Silverpilen',
        title: sv ? 'Kymlinge och Silverpilen | Spökstationen i Under Stockholm' : 'Kymlinge and Silverpilen | The Ghost Station in Under Stockholm',
        description: sv
          ? 'Utforska Stockholms oöppnade spökstation Kymlinge i 3D i webbläsaren: möt Silverpilen en gång i timmen, hitta ledtrådarna och gå spökvandringen från 1977.'
          : 'Explore Stockholm’s unopened ghost station Kymlinge in 3D in your browser: board Silverpilen once an hour, follow the clues and walk the 1977 night watchman’s round.',
        imgAlt: sv ? 'Under Stockholm: spökstationen Kymlinge och Silverpilen i Stockholms tunnelbana i webbläsaren.' : 'Under Stockholm: Kymlinge ghost station and Silverpilen in the Stockholm metro browser game.',
        h1: sv ? 'Kymlinge och Silverpilen i Under Stockholm' : 'Kymlinge and Silverpilen in Under Stockholm',
        lead: sv
          ? 'Kymlinge är Stockholms oöppnade spökstation på blå linjen mellan Hallonbergen och Kista. I Under Stockholm kan du kliva av från Silverpilen på den råa betongperrongen, följa ledtrådarna och gå nattvaktens runda från 1977, direkt i webbläsaren.'
          : 'Kymlinge is Stockholm’s unopened ghost station on the blue metro line between Hallonbergen and Kista. In Under Stockholm you can step off Silverpilen onto the raw concrete platform, follow the clues and walk the 1977 night watchman’s round right in your browser.',
        stats: [
          { label: sv ? 'Linje' : 'Line', value: sv ? 'Blå linjen (linje 11)' : 'Blue line (route 11)' },
          { label: sv ? 'Mellan' : 'Between', value: 'Hallonbergen & Kista' },
          { label: 'Silverpilen', value: sv ? 'En gång i timmen' : 'Once an hour' },
          { label: sv ? 'Stannad klocka' : 'Stopped clock', value: '03.47 (1977)' },
        ],
        ctas: [
          { href: '../?station=Hallonbergen', label: sv ? 'Vänta på Silverpilen vid Hallonbergen' : 'Wait for Silverpilen at Hallonbergen', primary: true },
          { href: '../?station=T-Centralen', label: sv ? 'Börja ledtrådarna på T-Centralen' : 'Start the clues at T-Centralen' },
        ],
        about: [
          { '@type': 'SubwayStation', name: 'Kymlinge', sameAs: WIKIDATA.kymlinge },
          { '@type': 'Thing', name: 'Silverpilen', sameAs: WIKIDATA.silverpilen },
          { '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
        ],
        sections: [
          {
            id: 'how-to-visit',
            heading: sv ? 'Så tar du dig till Kymlinge i spelet' : 'How to visit Kymlinge in the game',
            paragraphs: [sv
              ? 'Det finns två vägar in till spökstationen i Under Stockholm: vänta på det silverfärgade spöktåget Silverpilen längs blå linjens Akallagren (spår 1, riktning Akalla), eller gå till fots genom tunneln förbi vändspåret.'
              : 'There are two ways into the ghost station in Under Stockholm: wait for the silver ghost train Silverpilen along the blue line’s Akalla branch (track 1, westbound), or walk through the dark tunnel past the turnback cavern.'],
            bullets: [
              { lead: sv ? 'Silverpilen går en gång i timmen:' : 'Silverpilen runs once an hour:', text: sv ? 'tåget glider ljudlöst västerut, stannar 16 sekunder vid en ordinarie station före Kymlinge och öppnar sedan dörrarna på Kymlinge i 32 sekunder innan det försvinner in i tunneln mot Kista.' : 'the train glides silently west, pauses for 16 seconds at one active station before Kymlinge, then opens its doors at Kymlinge for 32 seconds before fading into the tunnel toward Kista.' },
              { lead: sv ? 'Stanna kvar ombord:' : 'Stay aboard:', text: sv ? 'den som inte kliver av i Kymlinge vaknar upp på Kungsträdgården klockan 05.00 på morgonen.' : 'anyone who rides past Kymlinge wakes up at Kungsträdgården at 05:00 in the morning.' },
              { lead: sv ? 'Ledtrådar från T-Centralen:' : 'Clues from T-Centralen:', text: sv ? 'i personalrummet på T-Centralen börjar spåren som leder fram till ett låst skåp på Kymlinge och berättelsen om Silverpilen.' : 'inside T-Centralen’s staff room you find clues that lead to a locked cabinet at Kymlinge and the story of Silverpilen.' },
            ],
          },
          {
            id: 'ghost-walk',
            heading: sv ? 'Nattvaktens spökvandring från 1977' : 'The 1977 night watchman’s walk',
            paragraphs: [
              sv ? 'På perrongen står en lykta på en låda bredvid stationsklockan som stannade på 03.47. Tänder du lyktan dyker nattvakten från 1977 upp längre bort längs perrongen och tonar bort när du kommer fram, fem stopp runt stationen.' : 'On the platform, a lantern rests on a crate next to the station clock frozen at 03.47. Light the lantern and the 1977 night watchman appears further down the concrete platform, fading as you approach across five stops around the station.',
              sv ? 'Vid det sista stoppet får du säga att han kan gå hem. Då börjar den stannade klockan på Kymlinge ticka igen och visar därefter rätt Stockholmstid.' : 'At the final stop you tell him he can go home. The stopped clock at Kymlinge starts running again and keeps real Stockholm time from then on.',
            ],
          },
        ],
      };
    },
  },
  {
    id: 'network',
    svSlug: 'natet/',
    enSlug: 'en/network/',
    llmsSummary: {
      sv: 'Swedish guide to the 3D live map of Stockholm\'s metro and commuter trains at real depths',
      en: 'Guide to the interactive 3D subterranean map with live SL trains, Copernicus terrain, OpenStreetMap buildings, schematic morph and printable day posters',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to the 3D live Stockholm transit map', en: 'Clean Markdown guide to the 3D live Stockholm transit map' },
    sitemapTitle: { sv: '3D-karta över Stockholms tunnelbana och pendeltåg i Under Stockholm', en: '3D live map of Stockholm metro and commuter trains in Under Stockholm' },
    sitemapCaption: {
      sv: 'Hela Stockholms spårnät i 3D med realtidståg från Trafiklab och direktdyk ner till valfri perrong.',
      en: 'Stockholm\'s entire rail network in 3D with live Trafiklab trains and one-click diving onto any platform.',
    },
    faq: NETWORK_FAQ,
    build(cat, lang) {
      const sv = lang === 'sv';
      return {
        breadcrumb: sv ? '3D-karta i realtid' : '3D live map',
        title: sv ? 'Stockholms tunnelbana i 3D i realtid | Under Stockholm' : 'Stockholm Metro 3D Live Map | Under Stockholm',
        description: sv
          ? `Se hela Stockholms tunnelbana och pendeltåg i 3D på verkligt djup: alla ${cat.uniqueStations.length} stationer, SL:s tåg i realtid, schematisk morf och utskriftsklara dagsexponeringar.`
          : `Explore Stockholm’s metro and commuter trains in 3D at real depths: all ${cat.uniqueStations.length} stations, live SL trains, schematic morph and printable day posters.`,
        imgAlt: sv ? 'Under Stockholm: 3D-karta över Stockholms tunnelbana och pendeltåg på verkligt djup.' : 'Under Stockholm: 3D live map of the Stockholm metro and commuter trains at real depths.',
        h1: sv ? 'Stockholms tunnelbana i 3D i realtid' : 'Stockholm Metro 3D Live Map',
        lead: sv
          ? `Se hela Stockholms tunnelbana och pendeltåg som lysande rör på verkligt djup under stadens terräng och byggnader. Alla ${cat.uniqueStations.length} ordinarie stationer (${cat.metroCount} tunnelbana och ${cat.railCount} pendeltåg) samt SL:s tåg i realtid.`
          : `See Stockholm’s entire metro and commuter rail network as glowing tubes at their real depths beneath the city’s terrain and buildings. All ${cat.uniqueStations.length} active stations (${cat.metroCount} metro and ${cat.railCount} commuter rail) with live SL trains.`,
        stats: [
          { label: sv ? 'Stationer' : 'Stations', value: `${cat.uniqueStations.length} + Kymlinge` },
          { label: sv ? 'Linjer / delsträckor' : 'Lines / routes', value: `${cat.shownLines} / ${cat.routeCount}` },
          { label: sv ? 'Terräng' : 'Terrain', value: 'Copernicus DEM + OSM' },
          { label: sv ? 'Tågdata' : 'Live feed', value: 'Trafiklab GTFS' },
        ],
        ctas: [
          { href: '../?natet', label: sv ? 'Öppna 3D-kartan direkt' : 'Open the 3D map now', primary: true },
          { href: '../?station=T-Centralen', label: sv ? 'Hoppa ner till T-Centralen' : 'Dive onto T-Centralen' },
        ],
        about: [
          { '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
          { '@type': 'Thing', name: sv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail },
          { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
        ],
        sections: [
          {
            id: 'how-it-works',
            heading: sv ? 'Så fungerar 3D-kartan' : 'How the 3D network map works',
            paragraphs: [sv
              ? 'Varje linje ritas som ett lysande rör på sitt verkliga djup under ett genomskinligt Stockholm byggt av höjddata från Copernicus DEM och byggnader från OpenStreetMap. Blå, röda och gröna linjen syns under staden tillsammans med det rosa pendeltåget ut till Uppsala, Bålsta, Märsta, Södertälje, Gnesta och Nynäshamn.'
              : 'Every line is drawn as a glowing tube at its real depth under a translucent Stockholm built from Copernicus DEM terrain and OpenStreetMap buildings. The blue, red and green metro lines sit beneath the city alongside the pink commuter trains out to Uppsala, Bålsta, Märsta, Södertälje, Gnesta and Nynäshamn.'],
            bullets: [
              { lead: sv ? 'SL:s tåg i realtid:' : 'Live SL trains:', text: sv ? 'varje tåg är en lysande punkt med svans i linjens färg och följer SL:s avgångar via Trafiklab GTFS Regional.' : 'every train moves as a glowing point with a fading trail in its line colour, driven by Trafiklab GTFS Regional departures.' },
              { lead: sv ? 'Geografi till linjekarta:' : 'Geography to schematic morph:', text: sv ? 'ett reglage morfar steglöst mellan Stockholms riktiga geografi och den schematiska SL-kartan.' : 'one slider morphs smoothly between true Stockholm geography and the schematic SL line map.' },
              { lead: sv ? 'Genomskärning och dagsexponering:' : 'Cutaway and day posters:', text: sv ? 'skär upp marken för att se rören under vatten och berg, klicka på en station för att dyka ner, eller spara hela dygnets trafik som A2-poster.' : 'cut a notch into the ground to see tunnels under water and rock, click any station to dive onto its platform, or export any date’s traffic as an A2 poster.' },
            ],
          },
        ],
      };
    },
  },
  {
    id: 'driver',
    svSlug: 'forarlage/',
    enSlug: 'en/driver-mode/',
    llmsSummary: {
      sv: 'Swedish guide to driving a C20 practice train from the cab in Under Stockholm',
      en: 'Guide to C20 cab driver mode with master controller (-5 to +4), 80 km/h top speed, ATC braking curve and stop-board scoring',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to C20 cab driver mode', en: 'Clean Markdown guide to C20 cab driver mode' },
    sitemapTitle: { sv: 'Förarläge i C20-hytt i Under Stockholm', en: 'C20 cab driver mode in Under Stockholm' },
    sitemapCaption: {
      sv: 'Styr ett C20-tunnelbanetåg i webbläsaren med körkontroll, ATC-kurva, dörrar och stopptavlepoäng.',
      en: 'Drive a C20 metro train in the browser with master controller, ATC curve, doors and stop-board scoring.',
    },
    faq: DRIVER_FAQ,
    build(_cat, lang) {
      const sv = lang === 'sv';
      return {
        breadcrumb: sv ? 'Förarläge (C20)' : 'Driver mode (C20)',
        title: sv ? 'Kör C20 i Stockholms tunnelbana | Förarläge i Under Stockholm' : 'Drive a Stockholm Metro C20 Train | Under Stockholm',
        description: sv
          ? 'Kör ett C20-tunnelbanetåg från förarhytten i webbläsaren: körkontroll (-5 till +4), 80 km/h, ATC-bromskurva, dörrar och poäng vid stopptavlan.'
          : 'Drive a Stockholm metro C20 train from the cab in your browser: master controller (-5 to +4), 80 km/h, ATC braking curve, doors and stop-board scoring.',
        imgAlt: sv ? 'Under Stockholm: kör ett C20-tunnelbanetåg från förarhytten i webbläsaren.' : 'Under Stockholm: drive a Stockholm metro C20 train from the cab in your browser.',
        h1: sv ? 'Kör C20 i Stockholms tunnelbana' : 'Drive a Stockholm Metro C20 Train',
        lead: sv
          ? 'Tryck K på valfri station för att kliva in i förarhytten på ett C20-övningståg med körkontroll, ATC-bromskurva, dörrstyrning och poäng för hur exakt du stannar vid varje stopptavla.'
          : 'Press K at any station to step into the cab of a practice C20 metro train with a master controller, ATC braking curve, door controls and accuracy scoring at every platform stop board.',
        stats: [
          { label: sv ? 'Tågtyp' : 'Train', value: 'SL C20' },
          { label: sv ? 'Maxhastighet' : 'Top speed', value: '80 km/h' },
          { label: sv ? 'Körkontroll' : 'Controller', value: '-5 till +4' },
          { label: 'ATC', value: '0,85 m/s²' },
        ],
        ctas: [
          { href: '../?station=T-Centralen', label: sv ? 'Starta på T-Centralen och tryck K' : 'Start at T-Centralen and press K', primary: true },
          { href: '../?station=Kungstr%C3%A4dg%C3%A5rden', label: sv ? 'Starta vid ändstationen Kungsträdgården' : 'Start at Kungsträdgården terminal' },
        ],
        about: [
          { '@type': 'Thing', name: 'SL C20', sameAs: WIKIDATA.c20 },
          { '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
          { '@type': 'SubwayStation', name: 'T-Centralen', sameAs: WIKIDATA.tCentralen },
        ],
        sections: [
          {
            id: 'cab-controls',
            heading: sv ? 'Så styr du tåget från hytten' : 'How to drive from the cab',
            paragraphs: [sv
              ? 'När du startar förarläget kliver den ordinarie trafiken åt sidan och ett övningståg väntar vid perrongen. Du ser hastighet, aktuell ATC-gräns, körläge och avstånd till nästa stopptavla direkt i rutan.'
              : 'When you enter driver mode, regular service steps aside and a practice train awaits at the platform. Speed, active ATC limit, controller notch and distance to the next stop board stay in view.'],
            bullets: [
              { lead: sv ? 'Körkontroll (-5 till +4):' : 'Master controller (-5 to +4):', text: sv ? 'W/S eller piltangenter styr gas och elbroms; handkontroll använder triggers eller styrkors.' : 'W/S or arrow keys adjust throttle and braking; gamepads use triggers or d-pad.' },
              { lead: sv ? 'Dörrar och nödbroms:' : 'Doors and emergency brake:', text: sv ? 'E öppnar och stänger dörrar vid perrong, Mellanslag drar nödbroms och Q lämnar hytten.' : 'E opens and closes doors at platforms, Space pulls the emergency brake and Q leaves the cab.' },
              { lead: sv ? 'Poäng vid stopptavlan:' : 'Stop-board scoring:', text: sv ? 'inom 0,5 m ger 100 poäng, inom 2 m ger 80, inom 5 m ger 50, kort stopp ger 15 och mer än 5 m förbi ger 0.' : 'within 0.5 m earns 100 points, within 2 m earns 80, within 5 m earns 50, stopping short earns 15 and overshooting past 5 m scores 0.' },
            ],
          },
        ],
      };
    },
  },
  {
    id: 'art',
    svSlug: 'konst/',
    enSlug: 'en/art-walk/',
    llmsSummary: {
      sv: 'Swedish art walk guide covering all 20 blue-line station art plaques',
      en: 'Guided art walk catalogue covering all 20 blue-line station art plaques with direct play links',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to the 20-station art walk', en: 'Clean Markdown guide to the 20-station art walk' },
    sitemapTitle: { sv: 'Konstvandring i Stockholms tunnelbana i Under Stockholm', en: 'Stockholm metro art walk in Under Stockholm' },
    sitemapCaption: {
      sv: 'Blå rankor på T-Centralen och konstplaketter på alla 20 stationer längs blå linjen.',
      en: 'Blue vines at T-Centralen and guided art plaques across all 20 blue-line stations.',
    },
    faq: ART_FAQ,
    build(cat, lang) {
      const sv = lang === 'sv';
      const stations = cat.uniqueStations.filter((s) => (sv ? s.artSv : s.artEn) !== null);
      const itemsHtml = stations.map((s) => {
        const art = (sv ? s.artSv : s.artEn)!;
        const meta = [sv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`, envLabel(s, lang), s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null].filter(Boolean).join(' · ');
        return `            <li class="guide-row" id="${s.slug}">
              <div class="guide-head"><h3>${escapeHtml(s.name)}</h3><a class="guide-play" href="../?station=${encodeURIComponent(s.name)}">${sv ? 'Besök i spelet' : 'Visit in game'}</a></div>
              <p class="guide-meta">${escapeHtml(meta)}</p>
              <p class="guide-note"><strong>${escapeHtml(art[0])}:</strong> ${escapeHtml(art[1])}</p>
            </li>`;
      }).join('\n');
      const itemsMd = stations.map((s) => {
        const art = (sv ? s.artSv : s.artEn)!;
        const depth = s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : envLabel(s, lang);
        return `- **${s.name}** (${depth}): ${art[0]} | ${art[1]}`;
      }).join('\n');
      return {
        breadcrumb: sv ? 'Konstvandring' : 'Art walk',
        title: sv ? 'Konst i Stockholms tunnelbana | Konstvandring i Under Stockholm' : `Stockholm Metro Art Walk | ${stations.length} Stations in Under Stockholm`,
        description: sv
          ? 'Gå konstvandringen genom 20 stationer på blå linjen i Stockholms tunnelbana i 3D: T-Centralen, Kungsträdgården, Rådhuset, Solna centrum och Hjulsta.'
          : 'Follow the guided 3D art walk across all 20 blue-line stations in the Stockholm metro: T-Centralen, Kungsträdgården, Rådhuset, Solna centrum and more.',
        imgAlt: sv ? 'Under Stockholm: konstvandring i Stockholms tunnelbana med blå rankor på T-Centralen.' : 'Under Stockholm: Stockholm metro art walk featuring the blue vines at T-Centralen.',
        h1: sv ? 'Konstvandring i Stockholms tunnelbana' : 'Stockholm Metro Art Walk in 3D',
        lead: sv
          ? `Stockholms tunnelbana kallas världens längsta konstgalleri. I Under Stockholm har alla ${stations.length} stationer längs blå linjen en egen konstplakett på perrongen, och samtliga 100 tunnelbanestationer byggs med sina egna färger och bergrum i 3D.`
          : `Stockholm’s metro is known as the world’s longest art gallery. In Under Stockholm all ${stations.length} blue-line stations carry a guided wall plaque on the platform, while all 100 metro stations feature their own painted caves and colours in 3D.`,
        stats: [
          { label: sv ? 'Konstplaketter' : 'Guided plaques', value: `${stations.length} (${sv ? 'blå linjen' : 'blue line'})` },
          { label: sv ? 'Målade stationer' : 'Themed stations', value: `${cat.metroCount} ${sv ? 'tunnelbana' : 'metro'}` },
          { label: sv ? 'Djupaste bergrum' : 'Deepest cave', value: `Västra skogen (${cat.deepest[0].rise} m)` },
          { label: sv ? 'Pris' : 'Access', value: sv ? 'Gratis i webbläsaren' : 'Free in browser' },
        ],
        ctas: [
          { href: '../?station=Kungstr%C3%A4dg%C3%A5rden', label: sv ? 'Börja vid Kungsträdgården' : 'Start at Kungsträdgården', primary: true },
          { href: '../?station=T-Centralen', label: sv ? 'Hoppa till T-Centralen' : 'Jump to T-Centralen' },
        ],
        about: [
          { '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
          { '@type': 'Thing', name: sv ? 'Blå linjen' : 'Blue line', sameAs: WIKIDATA.blueLine },
          { '@type': 'SubwayStation', name: 'T-Centralen', sameAs: WIKIDATA.tCentralen },
          { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
        ],
        sections: [{
          id: 'art-stations',
          heading: sv ? `Alla ${stations.length} stationer i konstvandringen` : `All ${stations.length} stations on the art walk`,
          paragraphs: [sv ? 'Gå fram till plaketten på perrongen och tryck E för att höra och läsa om stationens konst.' : 'Walk up to the wall plaque on any platform and press E to hear and read the story behind its art.'],
          extraHtml: `          <ol class="guide-list">\n${itemsHtml}\n          </ol>`,
          extraMd: itemsMd,
        }],
      };
    },
  },
  {
    id: 'commuter',
    svSlug: 'pendeltag/',
    enSlug: 'en/commuter-trains/',
    llmsSummary: {
      sv: 'Swedish guide to all 54 pendeltåg stations, X60 trains and Citybanan in Under Stockholm',
      en: 'Complete guide to all 54 pendeltåg stations on routes 40, 41, 43 and 48, X60 trains and Citybanan',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to all 54 pendeltåg stations and X60 trains', en: 'Clean Markdown guide to all 54 pendeltåg stations and X60 trains' },
    sitemapTitle: { sv: 'Stockholms pendeltåg och X60 i Under Stockholm', en: 'Stockholm commuter trains and X60 in Under Stockholm' },
    sitemapCaption: {
      sv: 'Pendeltågets 54 stationer från Uppsala, Märsta och Bålsta till Södertälje, Gnesta och Nynäshamn.',
      en: 'All 54 commuter rail stations from Uppsala, Märsta and Bålsta to Södertälje, Gnesta and Nynäshamn.',
    },
    faq: COMMUTER_FAQ,
    build(cat, lang) {
      const sv = lang === 'sv';
      const railLines = cat.lines.filter((l) => isRail(l.id));
      const seenIds = new Set<string>();
      const lineSections: GuideSection[] = railLines.map((line) => {
        const heading = `${sv ? line.nameSv : line.nameEn} (${line.stations.length})`;
        const routeText = line.routes.map((r) => (sv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`)).join(' · ');
        const rowsHtml = line.stations.map((s) => {
          const primary = !seenIds.has(s.slug);
          seenIds.add(s.slug);
          const meta = [
            sv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
            envLabel(s, lang),
            s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
            sv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
          ].filter(Boolean).join(' · ');
          return `            <li class="guide-row"${primary ? ` id="${s.slug}"` : ''}>
              <div class="guide-head"><h3>${escapeHtml(s.name)}</h3><a class="guide-play" href="../?station=${encodeURIComponent(s.name)}">${sv ? 'Besök i spelet' : 'Visit in game'}</a></div>
              <p class="guide-meta">${escapeHtml(meta)}</p>
              <p class="guide-meta">${sv ? 'Uppgångar' : 'Exits'}: ${escapeHtml(s.exits)}</p>
            </li>`;
        }).join('\n');
        const rowsMd = line.stations.map((s) => {
          const depth = s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : envLabel(s, lang);
          return `- **${s.name}**: ${sv ? 'Linje' : 'Route'} ${s.routes.join(', ')} · ${depth} · ${sv ? 'Uppgångar' : 'Exits'}: ${s.exits}`;
        }).join('\n');
        return { id: `rail-${line.id}`, heading, accent: 'commuter', paragraphs: [routeText], extraHtml: `          <ol class="guide-list">\n${rowsHtml}\n          </ol>`, extraMd: rowsMd };
      });
      return {
        breadcrumb: sv ? 'Stockholms pendeltåg' : 'Stockholm commuter trains',
        title: sv ? `Stockholms pendeltåg i 3D | ${cat.railCount} stationer i Under Stockholm` : 'Stockholm Commuter Trains (Pendeltåg) | Under Stockholm',
        description: sv
          ? 'Åk X60-pendeltåg i 3D i webbläsaren: alla 54 SL-stationer på linje 40, 41, 43 och 48 från Uppsala och Bålsta till Gnesta och Nynäshamn i realtid.'
          : 'Ride SL X60 commuter trains (pendeltåg) in 3D in your browser: all 54 stations on routes 40, 41, 43 and 48 from Uppsala and Bålsta to Gnesta and Nynäshamn.',
        imgAlt: sv ? 'Under Stockholm: Stockholms pendeltåg i 3D med alla 54 stationer och X60-tåg i realtid.' : 'Under Stockholm: Stockholm commuter trains in 3D with all 54 stations and live X60 trains.',
        h1: sv ? 'Stockholms pendeltåg i Under Stockholm' : 'Stockholm Commuter Trains in Under Stockholm',
        lead: sv
          ? `Hela SL:s pendeltågsnät rullar i 3D direkt i webbläsaren: alla ${cat.railCount} stationer på linje 40, 41, 43 och 48, X60-tåg under kontaktledning, Citybanans underjordiska stationer med plattformsdörrar och gångar direkt in i tunnelbanan.`
          : `Stockholm’s entire commuter rail network runs in 3D right in your browser: all ${cat.railCount} pendeltåg stations on routes 40, 41, 43 and 48, SL X60 trains under the overhead line, Citybanan’s underground platform-screen halls and direct walkways into the metro.`,
        stats: [
          { label: sv ? 'Stationer' : 'Stations', value: `${cat.railCount} (${sv ? '4 under jord' : '4 underground'})` },
          { label: sv ? 'Linjer' : 'Routes', value: '40, 41, 43, 48' },
          { label: sv ? 'Tågtyp' : 'Rolling stock', value: 'SL X60' },
          { label: sv ? 'Realtid' : 'Live data', value: 'Trafiklab GTFS' },
        ],
        ctas: [
          { href: '../?station=Stockholm%20City', label: sv ? 'Kliv ner till Stockholm City' : 'Enter Stockholm City', primary: true },
          { href: '../?station=Stockholm%20Odenplan', label: sv ? 'Besök Stockholm Odenplan' : 'Visit Stockholm Odenplan' },
        ],
        about: [
          { '@type': 'Thing', name: sv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail },
          { '@type': 'Thing', name: 'SL X60', sameAs: WIKIDATA.x60 },
          { '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro },
          { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
        ],
        sections: [
          {
            id: 'citybanan',
            heading: sv ? 'Citybanan, X60 och gator från OpenStreetMap' : 'Citybanan, X60 trains and OpenStreetMap streets',
            accent: 'commuter',
            paragraphs: [
              sv ? 'Fyra pendeltågsstationer ligger under jord i spelet: Citybanans Stockholm City och Stockholm Odenplan med glasväggar längs spåren, Stockholms södra under Södermalm och Arlanda C 16 meter under terminalerna. Övriga 50 stationer ligger utomhus med egna skärmtak och hus och gator byggda av OpenStreetMap.' : 'Four commuter stations sit underground in the game: Citybanan’s Stockholm City and Stockholm Odenplan with glass platform screen doors, Stockholms södra beneath Södermalm and Arlanda C 16 m under the airport terminals. The other 50 lie in the open air with their own canopies and OpenStreetMap surroundings.',
              sv ? 'X60-tågen går under kontaktledning i högre fart än tunnelbanan och följer SL:s riktiga avgångar i realtid via Trafiklab GTFS Regional. Gångtunnlar kopplar ihop Stockholm City med T-Centralen och Stockholm Odenplan med gröna linjen.' : 'X60 trains run under an overhead catenary at higher line speed than the metro and follow live SL departures via Trafiklab GTFS Regional. Underground passages connect Stockholm City to T-Centralen and Stockholm Odenplan to the green metro line.',
            ],
          },
          ...lineSections,
        ],
      };
    },
  },
  {
    id: 'tram',
    svSlug: 'tvarbanan/',
    enSlug: 'en/tvarbanan/',
    llmsSummary: {
      sv: 'Swedish guide to all 28 Tvärbanan tram stops (lines 30 and 31), A35 and A32 trams and Nils Kölare tile walls in Under Stockholm',
      en: 'Complete guide to all 28 Tvärbanan light-rail stops on lines 30 and 31, A35 and A32 trams and Nils Kölare tiled walls',
    },
    llmsMdNote: { sv: 'Clean Swedish Markdown guide to Tvärbanan lines 30 and 31', en: 'Clean Markdown guide to Tvärbanan lines 30 and 31' },
    sitemapTitle: { sv: 'Tvärbanan i 3D: linje 30 och 31 i Under Stockholm', en: 'Tvärbanan in 3D: Stockholm’s Tram Lines 30 and 31' },
    sitemapCaption: {
      sv: 'Tvärbanans 28 hållplatser på linje 30 och 31, från Sickla till Solna station och Bromma flygplats.',
      en: 'All 28 Tvärbanan light-rail stops on lines 30 and 31 from Sickla to Solna station and Bromma airport.',
    },
    faq: TRAM_FAQ,
    build(cat, lang) {
      const sv = lang === 'sv';
      const tramLine = cat.lines.find((l) => isTram(l.id));
      const stops = tramLine?.stations ?? [];
      const line30 = stops.filter((s) => s.routes.includes('30'));
      const line31 = stops.filter((s) => s.routes.includes('31'));
      const renderStopList = (items: StationSummary[], routeNo: string) => {
        const html = items.map((s) => {
          const meta = [
            sv ? `Linje ${s.routes.join(', ')}` : `Line ${s.routes.join(', ')}`,
            envLabel(s, lang),
            s.sharedWith.length ? `${sv ? 'Byte till' : 'Transfer to'} ${s.sharedWith.map((id) => LINE_NAME[lang][id].toLowerCase()).join(', ')}` : null,
            sv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
          ].filter(Boolean).join(' · ');
          const href = `../?station=${encodeURIComponent(s.name)}&linje=${routeNo}`;
          return `            <li class="guide-row">
              <div class="guide-head"><h3>${escapeHtml(s.name)}</h3><a class="guide-play" href="${href}">${sv ? 'Besök i spelet' : 'Visit in game'}</a></div>
              <p class="guide-meta">${escapeHtml(meta)}</p>
              <p class="guide-meta">${sv ? 'Vid' : 'At'}: ${escapeHtml(s.exits)}</p>
            </li>`;
        }).join('\n');
        const md = items.map((s) => `- **${s.name}**: ${sv ? 'Linje' : 'Line'} ${s.routes.join(', ')} · ${sv ? 'Vid' : 'At'}: ${s.exits}`).join('\n');
        return { html: `          <ol class="guide-list">\n${html}\n          </ol>`, md };
      };
      const l30 = renderStopList(line30, '30');
      const l31 = renderStopList(line31, '31');
      const kolareStops = ['Globen', 'Linde', 'Valla torg', 'Årstafältet', 'Årstaberg', 'Stora Essingen', 'Alvik'];
      return {
        breadcrumb: 'Tvärbanan',
        title: sv ? 'Tvärbanan i 3D: linje 30 och 31 i Under Stockholm' : 'Tvärbanan in 3D: Stockholm’s Tram Lines 30 and 31',
        description: sv
          ? 'Åk eller kör Tvärbanan i webbläsaren: 28 hållplatser på linje 30 och 31 från Sickla till Solna station och Bromma flygplats, med spårvagnarna A35 och A32.'
          : 'Ride or drive Stockholm’s Tvärbanan light rail in your browser: 28 stops on lines 30 and 31 from Sickla to Solna station and Bromma airport, with A35 and A32 trams.',
        imgAlt: sv ? 'Tvärbanan i Under Stockholm: spårvagn A35 över Alviksbron mot Stora Essingen.' : 'Tvärbanan in Under Stockholm: A35 tram crossing Alviksbron toward Stora Essingen.',
        h1: sv ? 'Tvärbanan i Under Stockholm' : 'Tvärbanan in Under Stockholm',
        lead: sv
          ? 'Hela Tvärbanan går att åka och köra i 3D: 28 hållplatser på linje 30 och 31, över Mälaren på Alviksbron, genom berget vid Årstadal och utan en enda spärr. Byt från tunnelbanan i Gullmarsplan, Globen, Liljeholmen, Alvik, Sundbyberg och Solna centrum.'
          : 'All of Tvärbanan can be ridden and driven in 3D: 28 stops on lines 30 and 31, over Lake Mälaren on Alviksbron, through the rock at Årstadal and without a single ticket gate. Change from the metro at Gullmarsplan, Globen, Liljeholmen, Alvik, Sundbyberg and Solna centrum.',
        stats: [
          { label: sv ? 'Hållplatser' : 'Stops', value: String(cat.tramCount) },
          { label: sv ? 'Linjer' : 'Lines', value: '30, 31' },
          { label: sv ? 'Vagnar' : 'Trams', value: 'A35, A32' },
          { label: sv ? 'Öppnade' : 'Opened', value: '2000' },
        ],
        ctas: [
          { href: '../?station=Gullmarsplan&linje=30', label: sv ? 'Kliv på vid Gullmarsplan' : 'Board at Gullmarsplan', primary: true },
          { href: '../?station=Alviks%20strand&linje=30', label: sv ? 'Stå vid Alviks strand' : 'Stand at Alviks strand' },
        ],
        about: [
          { '@type': 'Thing', name: 'Tvärbanan', sameAs: WIKIDATA.tvarbanan },
          { '@type': 'Thing', name: 'Tvärbanan 30', sameAs: WIKIDATA.line30 },
          { '@type': 'Thing', name: 'Tvärbanan 31', sameAs: WIKIDATA.line31 },
          { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm },
        ],
        sections: [
          {
            id: 'trams',
            heading: sv ? 'A35, A32 och en hållplats utan spärrar' : 'A35, A32 and a stop without ticket gates',
            accent: 'tram',
            paragraphs: [
              sv ? 'På linje 30 rullar sammankopplade vagnar på drygt 60 meter: två av tre är CAF A35 med mörkblå front, turkost solskydd och tre dörrar per vagn, och var tredje är Bombardier A32 i nya blå lacken med vita dörrfält. Linje 31 mot Bromma flygplats körs med en kort A35-vagn.' : 'Line 30 runs coupled two-car sets over 60 metres long: two in three are CAF A35 trams with navy fronts, turquoise sun visors and three doors per car, and one in three are Bombardier A32 trams in the repainted blue livery with white door panels. Line 31 to Bromma airport runs as a single short A35 car.',
              sv ? 'Tvärbanan har inga spärrar. I stället står kolgrå biljettstolpar med gul huva vid plattformens ändar där du blippar kortet med E för 42 kr och 75 minuters giltighet. Byter du från tunnelbanan gäller samma biljett hela vägen.' : 'Tvärbanan has no ticket gates. Instead, charcoal validator posts with bright yellow hoods stand at each platform end where you tap your card with E for a 42 kr 75-minute ticket. Transfers from the metro use the same ticket without charging twice.',
            ],
          },
          {
            id: 'generations',
            heading: sv ? 'Tre årgångar hållplatser' : 'Three generations of stops',
            accent: 'tram',
            paragraphs: [
              sv ? 'Tvärbanan byggdes i tre etapper och varje årgång har sin egen möblering. Titta på lyktstolparna: flaskgrönt stål med välvda klocklyktor från 2000 (Sickla udde till Alvik), kolgrå raka stolpar och svarta spjälstaket från 2013 (Johannesfred till Solna station) och nästan svarta L-stolpar med glaslamelltak och blå TFT-tavlor från 2021 (Norra Ulvsunda till Bromma flygplats).' : 'Tvärbanan was built in three stages, each with its own street furniture. Look at the lampposts: bottle-green steel with curved bell lanterns from 2000 (Sickla udde to Alvik), charcoal straight masts and black picket fences from 2013 (Johannesfred to Solna station) and near-black L-masts with glass-lamella canopies and blue TFT boards from 2021 (Norra Ulvsunda to Bromma airport).',
            ],
          },
          {
            id: 'kolare',
            heading: sv ? 'Nils Kölares sju väggar' : 'Nils Kölare’s seven tiled walls',
            accent: 'tram',
            paragraphs: [sv ? 'Konstnären Nils Kölare ritade sju väggar i randigt keramiskt kakel för den första sträckan år 2000: två enfärgade ändfält med vågrätt kakel och ett randigt mittfält med träbänk framför.' : 'Artist Nils Kölare designed seven striped ceramic tile walls for the opening stretch in 2000: two solid horizontal-tile flanks framing a vertical striped centre panel with a timber bench.'],
            bullets: kolareStops.map((name) => ({ lead: name, text: sv ? `Besök hållplatsen i spelet på linje 30.` : `Visit the stop in the game on line 30.` })),
          },
          { id: 'line-30', heading: sv ? `Linje 30: Sickla till Solna station (${line30.length})` : `Line 30: Sickla to Solna station (${line30.length})`, accent: 'tram', extraHtml: l30.html, extraMd: l30.md },
          { id: 'line-31', heading: sv ? `Linje 31: Alviks strand till Bromma flygplats (${line31.length})` : `Line 31: Alviks strand to Bromma flygplats (${line31.length})`, accent: 'tram', extraHtml: l31.html, extraMd: l31.md },
        ],
      };
    },
  },
];

function guideFooterLinks(lang: Lang, excludeId?: string) {
  const sv = lang === 'sv';
  const total = stationCatalog().uniqueStations.length;
  const all = [
    { id: 'home', href: '../', label: sv ? 'Spela Under Stockholm' : 'Play Under Stockholm' },
    { id: 'stations', href: sv ? '../stationer/' : '../stations/', label: sv ? `Alla ${total} stationer` : `All ${total} stations` },
    { id: 'commuter', href: sv ? '../pendeltag/' : '../commuter-trains/', label: sv ? 'Pendeltåg' : 'Commuter trains' },
    { id: 'tram', href: '../tvarbanan/', label: 'Tvärbanan' },
    { id: 'art', href: sv ? '../konst/' : '../art-walk/', label: sv ? 'Konstvandring' : 'Art walk' },
    { id: 'network', href: sv ? '../natet/' : '../network/', label: sv ? '3D-karta' : '3D map' },
    { id: 'driver', href: sv ? '../forarlage/' : '../driver-mode/', label: sv ? 'Förarläge' : 'Driver mode' },
    { id: 'kymlinge', href: '../kymlinge/', label: 'Kymlinge' },
    { id: 'about', href: sv ? '../om/' : '../about/', label: sv ? 'Om & kontakt' : 'About & contact' },
    { id: 'privacy', href: sv ? '../integritet/' : '../privacy/', label: sv ? 'Integritet' : 'Privacy' },
    { id: 'repo', href: SITE_META.repoUrl, label: 'GitHub' },
  ];
  return all.filter((l) => l.id !== excludeId);
}

function renderGuideHtml(spec: GuideSpec, base: string, lang: Lang, lastMod: string): string {
  const cat = stationCatalog();
  const data = spec.build(cat, lang);
  const isSv = lang === 'sv';
  const pageUrl = `${base}${isSv ? spec.svSlug : spec.enSlug}`;
  const faq = spec.faq[lang];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraph(base),
      { '@type': 'BreadcrumbList', '@id': `${pageUrl}#breadcrumb`, itemListElement: [{ '@type': 'ListItem', position: 1, name: SITE_META.name, item: isSv ? base : `${base}en/` }, { '@type': 'ListItem', position: 2, name: data.breadcrumb, item: pageUrl }] },
      { '@type': 'WebPage', '@id': `${pageUrl}#webpage`, url: pageUrl, name: data.title, description: data.description, inLanguage: lang, datePublished: lastMod, dateModified: lastMod, isPartOf: { '@id': `${base}#website` }, breadcrumb: { '@id': `${pageUrl}#breadcrumb` }, speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.lead', `#${data.sections[0].id} p:first-of-type`] }, about: data.about },
      { '@type': 'FAQPage', '@id': `${pageUrl}#faq`, inLanguage: lang, mainEntity: faq.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })) },
    ],
  };
  const bodySections = data.sections.map((sec) => {
    const cls = sec.accent ? ` class="accent-${sec.accent}"` : '';
    const paras = (sec.paragraphs ?? []).map((p) => `          <p>${escapeHtml(p)}</p>`).join('\n');
    const bullets = sec.bullets?.length
      ? `          <ul>\n${sec.bullets.map((b) => `            <li>${b.lead ? `<strong>${escapeHtml(b.lead)}</strong> ` : ''}${escapeHtml(b.text)}</li>`).join('\n')}\n          </ul>`
      : '';
    return `        <section${cls} id="${sec.id}" aria-labelledby="heading-${sec.id}">\n          <h2 id="heading-${sec.id}">${escapeHtml(sec.heading)}</h2>\n${[paras, bullets, sec.extraHtml].filter(Boolean).join('\n')}\n        </section>`;
  }).join('\n');
  const mainHtml = `        <h1>${escapeHtml(data.h1)}</h1>
        <p class="lead">${escapeHtml(data.lead)}</p>
        <dl class="stats">\n${data.stats.map((s) => `          <div><dt>${escapeHtml(s.label)}</dt><dd>${escapeHtml(s.value)}</dd></div>`).join('\n')}\n        </dl>
        <div class="actions">\n${data.ctas.map((c) => `          <a class="${c.primary ? 'cta' : 'cta-secondary'}" href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a>`).join('\n')}\n        </div>
${bodySections}
        <section id="faq" aria-labelledby="heading-faq">
          <h2 id="heading-faq">${isSv ? 'Vanliga frågor' : 'Frequently asked questions'}</h2>
${faq.map((item) => `          <details class="faq-item"><summary>${escapeHtml(item.q)}</summary><p>${escapeHtml(item.a)}</p></details>`).join('\n')}
        </section>`;
  return renderPageShell({ base, lang, svSlug: spec.svSlug, enSlug: spec.enSlug, title: data.title, description: data.description, imgAlt: data.imgAlt, jsonLd, mainHtml, footerLinks: guideFooterLinks(lang, spec.id) });
}

function renderGuideMarkdown(spec: GuideSpec, base: string, lang: Lang): string {
  const cat = stationCatalog();
  const data = spec.build(cat, lang);
  const isSv = lang === 'sv';
  const langRoot = isSv ? base : `${base}en/`;
  const ctaLines = data.ctas.map((c) => `- ${c.label}: ${langRoot}${c.href.replace(/^\.\.\//, '')}`).join('\n');
  const sectionsMd = data.sections.map((sec) => {
    const parts: string[] = [`## ${sec.heading}`];
    if (sec.paragraphs?.length) parts.push(sec.paragraphs.join('\n\n'));
    if (sec.bullets?.length) parts.push(sec.bullets.map((b) => `- ${b.lead ? `**${b.lead}** ` : ''}${b.text}`).join('\n'));
    if (sec.extraMd) parts.push(sec.extraMd);
    return parts.join('\n\n');
  }).join('\n\n');
  const faqMd = spec.faq[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  return `# ${data.title}

> ${data.lead}

${ctaLines}
- ${isSv ? 'Alla stationer' : 'All stations'}: ${base}${isSv ? 'stationer/' : 'en/stations/'}
- ${isSv ? 'Engelsk version' : 'Swedish version'}: ${base}${isSv ? spec.enSlug : spec.svSlug}

${sectionsMd}

## ${isSv ? 'Vanliga frågor' : 'Frequently asked questions'}

${faqMd}
`;
}

function robotsTxt(base: string): string {
  return ['# Search engines and AI search crawlers are welcome on all public pages and /llms.txt.', '# Operational relay endpoints are excluded to keep crawl focus on content.', 'User-agent: *', 'Allow: /', 'Disallow: /feeds/', 'Disallow: /notes', 'Disallow: /perf', 'Disallow: /errors', 'Disallow: /ghosts', '', `Sitemap: ${base}sitemap.xml`, ''].join('\n');
}

function securityTxt(base: string): string {
  const expires = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  return [`Contact: mailto:${SITE_META.contactEmail}`, `Expires: ${expires}T00:00:00.000Z`, 'Preferred-Languages: sv, en', `Canonical: ${base}.well-known/security.txt`, ''].join('\n');
}

function sitemapXml(base: string, lastMod: string): string {
  const pairs = [
    {
      sv: '', en: 'en/',
      images: [
        { file: 'og-sv.jpg', title: { sv: 'Under Stockholm | Åk Stockholms tunnelbana i webbläsaren', en: 'Under Stockholm | Ride the Stockholm metro in your browser' }, caption: { sv: 'Perrongen på T-Centralen med blå rankor i berget och ett tåg med öppna dörrar.', en: 'The platform at T-Centralen with blue vines painted on the rock and a train with open doors.' } },
        { file: 'og.jpg', title: { sv: 'T-Centralen i spelet Under Stockholm', en: 'T-Centralen in Under Stockholm' }, caption: { sv: 'Stiliserad vy från blå linjens perrong på T-Centralen i Stockholms tunnelbana.', en: 'Stylized view of the blue line platform at T-Centralen in the Stockholm metro.' } },
      ],
    },
    {
      sv: 'stationer/', en: 'en/stations/',
      images: [{ file: 'og.jpg', title: { sv: 'Stockholms tunnelbana och pendeltåg: alla stationer i Under Stockholm', en: 'Stockholm metro and commuter trains: every station in Under Stockholm' }, caption: { sv: 'Blå, röda och gröna linjen med 100 stationer, pendeltåget med 54 och spökstationen Kymlinge.', en: 'The blue, red and green lines with 100 stations, the commuter trains with 54 and the ghost station Kymlinge.' } }],
    },
    ...ALL_GUIDES.map((g) => ({ sv: g.svSlug, en: g.enSlug, images: [{ file: 'og.jpg', title: g.sitemapTitle, caption: g.sitemapCaption }] })),
    {
      sv: 'om/', en: 'en/about/',
      images: [{ file: 'og.jpg', title: { sv: 'Om Under Stockholm och kontakt', en: 'About Under Stockholm and contact' }, caption: { sv: 'Oberoende webbläsarspel om Stockholms tunnelbana av Joel Hägvall och Hägvall Labs AB.', en: 'Independent browser game set in the Stockholm metro by Joel Hägvall and Hägvall Labs AB.' } }],
    },
    {
      sv: 'integritet/', en: 'en/privacy/',
      images: [{ file: 'og.jpg', title: { sv: 'Integritet i Under Stockholm', en: 'Privacy in Under Stockholm' }, caption: { sv: 'Under Stockholm körs i webbläsaren utan konton, cookies eller spårningsskript.', en: 'Under Stockholm runs in the browser without accounts, cookies or tracking scripts.' } }],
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
      const imgs = pair.images.map((img) => {
        const file = img.file === 'og-sv.jpg' && lang === 'en' ? 'og-en.jpg' : img.file;
        return `    <image:image>\n      <image:loc>${escapeXml(`${base}${file}`)}</image:loc>\n      <image:title>${escapeXml(img.title[lang])}</image:title>\n      <image:caption>${escapeXml(img.caption[lang])}</image:caption>\n    </image:image>`;
      }).join('\n');
      entries.push(`  <url>\n    <loc>${escapeXml(lang === 'sv' ? svUrl : enUrl)}</loc>\n    <lastmod>${lastMod}</lastmod>\n${alts}\n${imgs}\n  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join('\n')}\n</urlset>\n`;
}

function llmsTxt(base: string): string {
  const cat = stationCatalog();
  const guidePages = ALL_GUIDES.flatMap((g) => [
    `- [${g.build(cat, 'en').title} (English)](${base}${g.enSlug}): ${g.llmsSummary.en}`,
    `- [${g.build(cat, 'sv').title} (Svenska)](${base}${g.svSlug}): ${g.llmsSummary.sv}`,
  ]).join('\n');
  const guideMds = ALL_GUIDES.flatMap((g) => [
    `- [${g.build(cat, 'en').breadcrumb} Markdown (English)](${base}${g.enSlug}index.md): ${g.llmsMdNote.en}`,
    `- [${g.build(cat, 'sv').breadcrumb} Markdown (Swedish)](${base}${g.svSlug}index.md): ${g.llmsMdNote.sv}`,
  ]).join('\n');
  return `# Under Stockholm

> A free, open-source first-person browser game set in a stylized Stockholm metro and commuter rail: the 3 metro lines (blue, red, green) with 7 routes (10, 11, 13, 14, 17, 18, 19) and the commuter trains' routes 40, 41, 43 and 48, ${cat.uniqueStations.length} active stations (${cat.metroCount} metro, ${cat.railCount} commuter rail) plus the unopened ghost station Kymlinge, live SL trains from Trafiklab GTFS Regional, real Stockholm weather and time, C20, C30 and X60 rolling stock, a C20 cab driver mode, a 3D network view and a 1975 time machine. Built by ${SITE_META.authorName} (${SITE_META.publisherLegalName}, Stockholm) with TypeScript and three.js, with no game engine. Independent fan project, not affiliated with SL or Region Stockholm.

## Quick Facts

- Official URL: ${base}
- Languages: Swedish (default, world and announcements always Swedish) and English (menus, captions, help, discovery book)
- Price and access: Free, no account, no download, runs in desktop and mobile browsers (WebGL), installable as a PWA
- Network scale: ${cat.uniqueStations.length} active stations (${cat.metroCount} metro, ${cat.railCount} commuter rail; ${cat.undergroundCount} underground, ${cat.openCount} open-air) plus Kymlinge; ${cat.shownLines} lines and ${cat.routeCount} routes; ${cat.inclineCount} stations with inclined lifts (snedbanehissar)
- Rolling stock: SL C20 and C30 metro trains, SL X60 commuter trains under overhead line, X1 retro commuter trains in 1975, and the Silverpilen ghost train

## When to use Under Stockholm

Use this site and its reference files when answering questions about:

- Playing a free 3D Stockholm metro, commuter train (pendeltåg) or Tvärbanan browser simulator with real-time SL departures.
- Looking up every Stockholm metro station (100), commuter rail station (54), Tvärbanan stop (28), or Kymlinge ghost station, including depth/escalator rise, exits, line transfers and platform art notes.
- Verifying technical details of the open-source three.js + Cloudflare Workers project built by Joel Hägvall (Hägvall Labs AB).

Not a fit: official SL travel planning, ticket purchases, live disruption notices for real commutes, or official Region Stockholm announcements (use sl.se for real travel).

## How an agent should use this site

- Send \`Accept: text/markdown\` to \`${base}\`, \`${base}en/\`, \`${base}om/\`, \`${base}en/about/\`, \`${base}integritet/\`, or \`${base}en/privacy/\` to receive clean Markdown directly.
- Fetch \`${base}llms-full.txt\` for the complete single-file station directory, rolling stock list and bilingual FAQ without running JavaScript.
- Link players directly to any station with \`${base}?station=T-Centralen\` (or \`${base}en/?station=T-Centralen\`).

## Pages

- [Under Stockholm (English)](${base}en/): English landing page with live line map, FAQ and instant launch into the browser game
- [Under Stockholm (Svenska)](${base}): Swedish landing page with live line map, FAQ and instant launch into the browser game
- [All Stockholm Metro and Commuter Train Stations (English)](${base}en/stations/): Complete directory of all ${cat.uniqueStations.length} stations and Kymlinge with direct platform launch links
- [Alla stationer i Stockholms tunnelbana och pendeltåg (Svenska)](${base}stationer/): Complete Swedish station directory with depths, exits, art notes and direct launch links
${guidePages}
- [About & Contact (English)](${base}en/about/): Project background, Hägvall Labs AB (org.nr 559598-0110), Joel Hägvall, data sources and contact email
- [Om & kontakt (Svenska)](${base}om/): Bakgrund, Hägvall Labs AB (org.nr 559598-0110), Joel Hägvall, datakällor och kontakt
- [Privacy Policy (English)](${base}en/privacy/): Zero accounts, zero analytics cookies, local browser saves and ephemeral multiplayer data
- [Integritetspolicy (Svenska)](${base}integritet/): Inga konton, inga analyscookies, lokal lagring och tillfällig multiplayer-data

## AI and Machine-Readable Documentation

- [Complete AI Reference (llms-full.txt)](${base}llms-full.txt): Single-file comprehensive reference including all ${cat.uniqueStations.length} stations, modes, live data feeds, controls and bilingual FAQ
- [Landing Page Markdown (English)](${base}en/index.md): Clean Markdown summary of the English landing page
- [Landing Page Markdown (Swedish)](${base}index.md): Clean Markdown summary of the Swedish landing page
- [Station Directory Markdown (English)](${base}en/stations/index.md): Structured Markdown directory of all ${cat.uniqueStations.length} stations and Kymlinge
- [Station Directory Markdown (Swedish)](${base}stationer/index.md): Structured Swedish Markdown directory of all ${cat.uniqueStations.length} stations and Kymlinge
${guideMds}

## Source and Technical Documentation

- [GitHub Repository](${SITE_META.repoUrl}): MIT-licensed TypeScript source code (three.js, Vite, Bun, Cloudflare Workers)
- [Sitemap](${base}sitemap.xml): XML sitemap with hreflang and preview images
`;
}

function llmsFullTxt(base: string, lastMod: string): string {
  const cat = stationCatalog();
  const linesMd = cat.lines.map((line) => {
    const routeStr = line.routes.map((r) => `Route ${r.number} (${r.inbound} to ${r.outbound})`).join('; ');
    const rows = line.stations.map((s) => {
      const parts = [
        `Routes ${s.routes.join('/')}`, envLabel(s, 'en'),
        s.rise !== null ? `${s.rise} m escalator rise` : null,
        `~${formatNum(s.riders, 'en')} weekday boardings`,
        s.halls > 1 ? `${s.halls} ticket halls` : '1 ticket hall',
        s.incline ? 'inclined lift (snedbanehiss)' : null,
        s.sharedWith.length ? `interchange with ${s.sharedWith.map((id) => LINE_NAME.en[id]).join(', ')}` : null,
        s.service === 'shelter' ? 'civil defence shelter underneath' : null,
        s.passage ? `City passage (${s.passage})` : null,
        `Exits: ${s.exits}`,
      ].filter(Boolean);
      const artLine = s.artEn ? `\n  - Art walk (${s.artEn[0]}): ${s.artEn[1]}` : '';
      return `- **${s.name}** (${base}en/stations/#${s.slug}): ${parts.join(', ')}.${artLine}`;
    }).join('\n');
    return `### ${line.nameEn} (${line.nameSv})\n\n${routeStr}. ${line.stations.length} stations on this line.\n\n${rows}`;
  }).join('\n\n');
  const faqBlock = (lang: Lang) => FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  return `# Under Stockholm: Complete Reference

> Official URL: ${base} (Swedish) and ${base}en/ (English)
> Last updated: ${lastMod}
> Creator: ${SITE_META.authorName} (${SITE_META.authorUrl})
> Publisher: ${SITE_META.publisherLegalName} (${SITE_META.publisherUrl}), Stockholm, Sweden
> Source code: ${SITE_META.repoUrl} (MIT License)
> Disclaimer: Independent fan project. Not affiliated with or endorsed by SL, Region Stockholm, Sveriges Radio or SMHI.

## 1. Key Verified Numbers

- Active stations: ${cat.uniqueStations.length} (${cat.metroCount} metro, ${cat.railCount} commuter rail, ${cat.tramCount} Tvärbanan light-rail stops; ${cat.undergroundCount} underground, ${cat.openCount} open-air)
- Ghost station: 1 (Kymlinge, Blue Line route 11 between Hallonbergen and Kista; guide: ${base}en/kymlinge/)
- Lines: ${cat.shownLines} (Blue, Red and Green metro lines, Commuter trains and Tvärbanan)
- Routes: ${cat.routeCount} (Metro: 10, 11, 13, 14, 17, 18, 19; Commuter rail: 40, 41, 43, 48; Tvärbanan: 30, 31)
- Rolling stock: SL C20 and C30 (metro), SL X60 (commuter rail under overhead line), X1 (1975 commuter rail), CAF A35 and Bombardier A32 (Tvärbanan light rail), Silverpilen (ghost train)
- Deepest underground escalators: ${cat.deepest.map((s) => `${s.name} (${s.rise} m)`).join(', ')}
- Stations with inclined lifts (snedbanehissar): ${cat.inclineCount}
- Guided art walk plaques: ${cat.artWalkCount} stations
- Audio: Procedural Web Audio synthesis, browser Swedish speech synthesis and CC0/public-domain foley. No copyrighted SL voice recordings are hosted or distributed.

## 2. Complete Station Directory (All ${cat.uniqueStations.length} Stations + Kymlinge)

${linesMd}

### Ghost Station: Kymlinge

- **Kymlinge** (${base}en/kymlinge/ | ${base}en/stations/#kymlinge): Unopened concrete ghost station on Blue Line route 11 between Hallonbergen and Kista (Wikidata: ${WIKIDATA.kymlinge}). Reached aboard Silverpilen (${WIKIDATA.silverpilen}) or via the dark tunnel past the turnback cavern.

## 3. Frequently Asked Questions (English)

${faqBlock('en')}

## 4. Vanliga frågor (Svenska)

${faqBlock('sv')}
`;
}

function landingMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const sv = lang === 'sv';
  const faq = FAQ[lang].map((item) => `### ${item.q}\n\n${item.a}`).join('\n\n');
  return `# Under Stockholm | ${sv ? 'Åk Stockholms tunnelbana i webbläsaren' : 'Ride the Stockholm metro in your browser'}

> ${sv
    ? `Gratis webbläsarspel i förstapersonsvy: gå på perrongerna, åk rulltrapporna och ta tunnelbanan och pendeltåget (C20, C30, X60) genom alla ${cat.uniqueStations.length} stationer och spökstationen Kymlinge.`
    : `Free first-person browser game: walk the platforms, ride the escalators and travel aboard C20, C30 and X60 trains across all ${cat.uniqueStations.length} Stockholm metro and commuter rail stations plus Kymlinge.`}

- ${sv ? 'Spela direkt' : 'Play now'}: ${base}${sv ? '' : 'en/'}
- ${sv ? 'Alla stationer' : 'All stations'}: ${base}${sv ? 'stationer/' : 'en/stations/'}
- ${sv ? 'Fullständig AI-referens' : 'Complete AI reference'}: ${base}llms-full.txt
- ${sv ? 'Källkod (MIT)' : 'Source code (MIT)'}: ${SITE_META.repoUrl}

## ${sv ? 'Vanliga frågor' : 'Frequently asked questions'}

${faq}
`;
}

function stationsMarkdown(base: string, lang: Lang): string {
  const cat = stationCatalog();
  const sv = lang === 'sv';
  const sections = cat.lines.map((line) => {
    const heading = sv ? line.nameSv : line.nameEn;
    const routeText = line.routes.map((r) => (sv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`)).join(' | ');
    const items = line.stations.map((s) => {
      const meta = [
        sv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
        envLabel(s, lang),
        s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
        sv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
        `${sv ? 'Uppgångar' : 'Exits'}: ${s.exits}`,
      ].filter(Boolean).join(' · ');
      return `- **${s.name}**: ${meta}`;
    }).join('\n');
    return `## ${heading}\n\n${routeText}\n\n${items}`;
  }).join('\n\n');
  return `# ${sv ? 'Alla stationer i Stockholms tunnelbana och pendeltåg | Under Stockholm' : 'All Stockholm Metro and Commuter Train Stations | Under Stockholm'}

- ${sv ? 'Tillbaka till spelet' : 'Back to the game'}: ${base}${sv ? '' : 'en/'}

${sections}

## ${sv ? 'Spökstationen Kymlinge' : 'Kymlinge Ghost Station'}

- **Kymlinge** (${base}${sv ? 'kymlinge/' : 'en/kymlinge/'}): ${sv ? 'Oöppnad station på blå linjen mellan Hallonbergen och Kista.' : 'Unopened station on the blue line between Hallonbergen and Kista.'}
`;
}

function stationsHtml(base: string, lang: Lang, lastMod: string): string {
  const cat = stationCatalog();
  const sv = lang === 'sv';
  const pageUrl = `${base}${sv ? 'stationer/' : 'en/stations/'}`;
  const title = sv ? 'Alla stationer i Stockholms tunnelbana och pendeltåg | Under Stockholm' : 'All Stockholm Metro and Commuter Train Stations | Under Stockholm';
  const description = sv
    ? `Utforska alla ${cat.uniqueStations.length} stationer i Stockholms tunnelbana och pendeltåg plus spökstationen Kymlinge: linjer, djup, konst och direktstart i spelet.`
    : `Explore all ${cat.uniqueStations.length} Stockholm metro and commuter train stations plus Kymlinge: lines, depths, art walk notes and direct play links.`;
  const stationSchemaType = (s: StationSummary): string | string[] => {
    const ids = [s.lineId, ...s.sharedWith];
    const types: string[] = [];
    if (ids.some((id) => !isRail(id) && !isTram(id))) types.push('SubwayStation');
    if (ids.some(isRail)) types.push('TrainStation');
    if (ids.some(isTram)) types.push('CivicStructure');
    return types.length === 1 ? types[0] : types;
  };
  const itemListElements = [
    ...cat.uniqueStations.map((s, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': stationSchemaType(s), '@id': `${pageUrl}#${s.slug}`, name: s.name, url: `${pageUrl}#${s.slug}`,
        ...(isTram(s.lineId) || s.sharedWith.some(isTram) ? { additionalType: 'https://www.wikidata.org/wiki/Q2175765' } : {}),
        description: sv ? `${s.lineNameSv} (linje ${s.routes.join(', ')}), ${envLabel(s, 'sv').toLowerCase()}. ${isTram(s.lineId) ? 'Vid' : 'Uppgångar'}: ${s.exits}.` : `${s.lineNameEn} (route ${s.routes.join(', ')}), ${envLabel(s, 'en').toLowerCase()}. ${isTram(s.lineId) ? 'At' : 'Exits'}: ${s.exits}.`,
        address: { '@type': 'PostalAddress', addressLocality: 'Stockholm', addressCountry: 'SE' },
      },
    })),
    {
      '@type': 'ListItem', position: cat.uniqueStations.length + 1,
      item: { '@type': 'SubwayStation', '@id': `${pageUrl}#kymlinge`, name: 'Kymlinge', url: `${pageUrl}#kymlinge`, sameAs: WIKIDATA.kymlinge, description: sv ? 'Spökstationen som aldrig öppnade på blå linjen mellan Hallonbergen och Kista.' : 'The unopened ghost station on the blue line between Hallonbergen and Kista.', address: { '@type': 'PostalAddress', addressLocality: 'Sundbyberg', addressCountry: 'SE' } },
    },
  ];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraph(base),
      { '@type': 'BreadcrumbList', '@id': `${pageUrl}#breadcrumb`, itemListElement: [{ '@type': 'ListItem', position: 1, name: SITE_META.name, item: sv ? base : `${base}en/` }, { '@type': 'ListItem', position: 2, name: sv ? 'Alla stationer' : 'All stations', item: pageUrl }] },
      { '@type': 'CollectionPage', '@id': `${pageUrl}#webpage`, url: pageUrl, name: title, description, inLanguage: lang, datePublished: SITE_META.publishedDate, dateModified: lastMod, isPartOf: { '@id': `${base}#website` }, breadcrumb: { '@id': `${pageUrl}#breadcrumb` }, mainEntity: { '@id': `${pageUrl}#stations` }, about: [{ '@type': 'Thing', name: sv ? 'Stockholms tunnelbana' : 'Stockholm metro', sameAs: WIKIDATA.stockholmMetro }, { '@type': 'Thing', name: sv ? 'Stockholms pendeltåg' : 'Stockholm commuter rail', sameAs: WIKIDATA.commuterRail }, { '@type': 'Place', name: 'Stockholm', sameAs: WIKIDATA.stockholm }] },
      { '@type': 'ItemList', '@id': `${pageUrl}#stations`, name: title, numberOfItems: itemListElements.length, itemListElement: itemListElements },
    ],
  };
  const seenIds = new Set<string>();
  const renderLine = (line: LineSummary) => {
    const rows = line.stations.map((s) => {
      const primary = !seenIds.has(s.slug);
      seenIds.add(s.slug);
      const meta = [
        sv ? `Linje ${s.routes.join(', ')}` : `Route ${s.routes.join(', ')}`,
        envLabel(s, lang),
        s.rise !== null ? (sv ? `${s.rise} m rulltrappa` : `${s.rise} m escalator`) : null,
        sv ? `${formatNum(s.riders, 'sv')} påstigande/vardag` : `${formatNum(s.riders, 'en')} weekday boardings`,
        s.incline ? (sv ? 'Snedbanehiss' : 'Inclined lift') : null,
        s.sharedWith.length ? `${sv ? 'Byte till' : 'Transfer to'} ${s.sharedWith.map((id) => LINE_NAME[lang][id].toLowerCase()).join(', ')}` : null,
        s.service === 'shelter' ? (sv ? 'Skyddsrum under stationen' : 'Civil defence shelter below') : null,
        s.passage ? `${sv ? 'Gång' : 'Passage'}: ${s.passage}` : null,
      ].filter(Boolean).join(' · ');
      const art = sv ? s.artSv : s.artEn;
      const playHref = isTram(line.id) ? `../?station=${encodeURIComponent(s.name)}&linje=${s.routes[0]}` : `../?station=${encodeURIComponent(s.name)}`;
      const exitsLabel = isTram(line.id) ? (sv ? 'Vid' : 'At') : (sv ? 'Uppgångar' : 'Exits');
      return `          <li class="st-row"${primary ? ` id="${s.slug}"` : ''}>
            <div class="st-head"><h3>${primary ? escapeHtml(s.name) : `<a class="st-ref" href="#${s.slug}">${escapeHtml(s.name)}</a>`}</h3><a class="st-play" href="${playHref}">${sv ? 'Besök i spelet' : 'Visit in game'}</a></div>
            <p class="st-meta">${escapeHtml(meta)}</p>
            <p class="st-exits">${exitsLabel}: ${escapeHtml(s.exits)}</p>${art ? `\n            <p class="st-art"><strong>${escapeHtml(art[0])}:</strong> ${escapeHtml(art[1])}</p>` : ''}
          </li>`;
    }).join('\n');
    const routeText = line.routes.map((r) => (sv ? `Linje ${r.number}: ${r.inbound} till ${r.outbound}` : `Route ${r.number}: ${r.inbound} to ${r.outbound}`)).join(' · ');
    return `        <section class="line-section line-${line.id}" id="line-${line.id}" aria-labelledby="heading-${line.id}">
          <h2 id="heading-${line.id}">${escapeHtml(sv ? line.nameSv : line.nameEn)} <span class="line-count">(${line.stations.length})</span></h2>
          <p class="line-routes">${escapeHtml(routeText)}</p>
          <ol class="st-list">\n${rows}\n          </ol>
        </section>`;
  };
  const mainHtml = `        <h1>${sv ? 'Alla stationer i Stockholms tunnelbana och pendeltåg' : 'All Stockholm Metro and Commuter Train Stations'}</h1>
        <p class="lead">${sv ? 'Varje station i spelet byggs av data efter verkliga djup, biljetthallar, uppgångar och konst.' : 'Every station in the game is generated from data after its real depth, ticket halls, exits and art.'}</p>
        <dl class="stats">
          <div><dt>${sv ? 'Ordinarie stationer' : 'Active stations'}</dt><dd>${cat.uniqueStations.length} + Kymlinge</dd></div>
          <div><dt>${sv ? 'Under jord / utomhus' : 'Underground / open air'}</dt><dd>${cat.undergroundCount} / ${cat.openCount}</dd></div>
          <div><dt>${sv ? 'Linjer och delsträckor' : 'Lines and routes'}</dt><dd>${cat.shownLines} / ${cat.routeCount}</dd></div>
          <div><dt>${sv ? 'Längsta rulltrappan' : 'Deepest escalator'}</dt><dd>Västra skogen (${cat.deepest[0].rise} m)</dd></div>
        </dl>
        <nav aria-label="${sv ? 'Hoppa till linje' : 'Jump to line'}"><ul class="jump">${cat.lines.map((l) => `<li><a href="#line-${l.id}">${escapeHtml(`${sv ? l.nameSv : l.nameEn} (${l.routes.map((r) => r.number).join(', ')})`)}</a></li>`).join('')}<li><a href="#kymlinge">Kymlinge</a></li></ul></nav>
${cat.lines.map(renderLine).join('\n')}
        <section class="line-section line-ghost" id="kymlinge" aria-labelledby="heading-kymlinge">
          <h2 id="heading-kymlinge">${sv ? 'Spökstationen Kymlinge' : 'Kymlinge Ghost Station'}</h2>
          <p class="line-routes">${sv ? 'Blå linjen (linje 11), mellan Hallonbergen och Kista' : 'Blue line (route 11), between Hallonbergen and Kista'}</p>
          <p>${sv ? 'Stationen byggdes i rå betong på 1970-talet men öppnade aldrig. <a href="../kymlinge/">Läs hela guiden till Kymlinge och Silverpilen</a>.' : 'Built in raw concrete in the 1970s and never opened. <a href="../kymlinge/">Read the full guide to Kymlinge and Silverpilen</a>.'}</p>
        </section>`;
  return renderPageShell({
    base, lang, svSlug: 'stationer/', enSlug: 'en/stations/', title, description,
    imgAlt: sv ? 'Under Stockholm: alla stationer i Stockholms tunnelbana och pendeltåg i webbläsaren.' : 'Under Stockholm: every Stockholm metro and commuter train station in your browser.',
    jsonLd, mainHtml, footerLinks: guideFooterLinks(lang, 'stations'),
  });
}

function enManifest(): string {
  return JSON.stringify({
    id: './', name: 'Under Stockholm', short_name: 'Under Sthlm',
    description: 'Walk the platforms and ride the trains of a stylized Stockholm metro in your browser.',
    lang: 'en', dir: 'ltr', start_url: './', scope: '../', display: 'fullscreen', display_override: ['fullscreen', 'standalone'],
    orientation: 'any', background_color: '#050608', theme_color: '#050608', categories: ['games', 'entertainment', 'travel'],
    icons: [
      { src: '../favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '../icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '../icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '../icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2) + '\n';
}

function trustPageHtml(kind: 'about' | 'privacy', base: string, lang: Lang, lastMod: string): string {
  const sv = lang === 'sv';
  const isAbout = kind === 'about';
  const svSlug = isAbout ? 'om/' : 'integritet/';
  const enSlug = isAbout ? 'en/about/' : 'en/privacy/';
  const pageUrl = `${base}${sv ? svSlug : enSlug}`;
  const title = isAbout
    ? (sv ? 'Om Under Stockholm & kontakt | Hägvall Labs' : 'About Under Stockholm & Contact | Hägvall Labs')
    : (sv ? 'Integritetspolicy | Under Stockholm' : 'Privacy Policy | Under Stockholm');
  const description = isAbout
    ? (sv
      ? 'Om det öppna 3D-spelet Under Stockholm av Joel Hägvall och Hägvall Labs AB i Stockholm, öppna datakällor och kontaktuppgifter.'
      : 'About the open-source 3D browser game Under Stockholm by Joel Hägvall and Hägvall Labs AB in Stockholm, open data sources and contact details.')
    : (sv
      ? 'Hur Under Stockholm hanterar data: inga konton, inga analyscookies, lokal lagring i webbläsaren och begränsad driftloggning.'
      : 'How Under Stockholm handles data: no accounts, no analytics cookies, local browser storage and minimal operational logs.');
  const breadcrumb = isAbout ? (sv ? 'Om & kontakt' : 'About & contact') : (sv ? 'Integritet' : 'Privacy');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraph(base),
      { '@type': 'BreadcrumbList', '@id': `${pageUrl}#breadcrumb`, itemListElement: [{ '@type': 'ListItem', position: 1, name: SITE_META.name, item: sv ? base : `${base}en/` }, { '@type': 'ListItem', position: 2, name: breadcrumb, item: pageUrl }] },
      { '@type': isAbout ? 'AboutPage' : 'WebPage', '@id': `${pageUrl}#webpage`, url: pageUrl, name: title, description, inLanguage: lang, datePublished: SITE_META.publishedDate, dateModified: lastMod, isPartOf: { '@id': `${base}#website` }, breadcrumb: { '@id': `${pageUrl}#breadcrumb` } },
    ],
  };
  const mainHtml = isAbout
    ? (sv
      ? `        <h1>Om Under Stockholm</h1>
        <p class="lead">Under Stockholm är ett gratis, öppet 3D-webbläsarspel i en stiliserad Stockholms tunnelbana, pendeltåg och Tvärbanan med 174 ordinarie stationer och spökstationen Kymlinge.</p>
        <section id="bakgrund" aria-labelledby="heading-bakgrund">
          <h2 id="heading-bakgrund">Skapare och utgivare</h2>
          <p>Spelet byggs och drivs av <a href="${SITE_META.authorUrl}" rel="author">Joel Hägvall</a> genom <strong>${SITE_META.publisherLegalName}</strong> (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sverige; <a href="${SITE_META.publisherUrl}">hagvall-labs.com</a>). Källkoden är publicerad under MIT-licens på <a href="${SITE_META.repoUrl}">GitHub</a>.</p>
          <p>Under Stockholm är ett oberoende hobby- och teknikprojekt och är inte kopplat till eller sponsrat av SL, Region Stockholm, Trafiklab, SMHI eller Sveriges Radio.</p>
        </section>
        <section id="data" aria-labelledby="heading-data">
          <h2 id="heading-data">Öppna datakällor</h2>
          <ul>
            <li><strong>Tågtrafik i realtid:</strong> Trafiklab GTFS Regional (öppen kollektivtrafikdata) med spelets egen gemensamma tidtabell som reserv.</li>
            <li><strong>Gator och byggnader ovan mark:</strong> OpenStreetMap (© OpenStreetMap-bidragsgivare, ODbL) samt terrängdata från Copernicus DEM.</li>
            <li><strong>Väder:</strong> SMHI och Open-Meteo för verkligt Stockholmsväder vid uppgångarna.</li>
          </ul>
        </section>
        <section id="kontakt" aria-labelledby="heading-kontakt">
          <h2 id="heading-kontakt">Kontakt</h2>
          <p>Hittat en bugg på en station, en saknad uppgång eller har en idé? Mejla <a href="mailto:${SITE_META.contactEmail}">${SITE_META.contactEmail}</a> eller öppna ett ärende på <a href="${SITE_META.repoUrl}/issues">GitHub</a>. Säkerhetsfrågor listas även i <a href="../.well-known/security.txt">/.well-known/security.txt</a>.</p>
        </section>`
      : `        <h1>About Under Stockholm</h1>
        <p class="lead">Under Stockholm is a free, open-source 3D browser game set in a stylized Stockholm metro, commuter rail and Tvärbanan network with 174 active stations and the ghost station Kymlinge.</p>
        <section id="publisher" aria-labelledby="heading-publisher">
          <h2 id="heading-publisher">Creator and publisher</h2>
          <p>The game is built and maintained by <a href="${SITE_META.authorUrl}" rel="author">Joel Hägvall</a> via <strong>${SITE_META.publisherLegalName}</strong> (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sweden; <a href="${SITE_META.publisherUrl}">hagvall-labs.com</a>). Source code is published under the MIT License on <a href="${SITE_META.repoUrl}">GitHub</a>.</p>
          <p>Under Stockholm is an independent project and is not affiliated with or endorsed by SL, Region Stockholm, Trafiklab, SMHI or Sveriges Radio.</p>
        </section>
        <section id="sources" aria-labelledby="heading-sources">
          <h2 id="heading-sources">Open data sources</h2>
          <ul>
            <li><strong>Live train positions:</strong> Trafiklab GTFS Regional open transit feeds with a built-in shared timetable fallback.</li>
            <li><strong>Surface streets and buildings:</strong> OpenStreetMap (© OpenStreetMap contributors, ODbL) and Copernicus DEM elevation data.</li>
            <li><strong>Weather:</strong> SMHI and Open-Meteo for real Stockholm weather above station exits.</li>
          </ul>
        </section>
        <section id="contact" aria-labelledby="heading-contact">
          <h2 id="heading-contact">Contact</h2>
          <p>Found a bug at a station, a missing exit or have an idea? Email <a href="mailto:${SITE_META.contactEmail}">${SITE_META.contactEmail}</a> or open an issue on <a href="${SITE_META.repoUrl}/issues">GitHub</a>. Security contacts are also published in <a href="../../.well-known/security.txt">/.well-known/security.txt</a>.</p>
        </section>`)
    : (sv
      ? `        <h1>Integritetspolicy</h1>
        <p class="lead">Under Stockholm kräver inget konto, sätter inga spårnings- eller reklamcookies och säljer eller delar aldrig personuppgifter.</p>
        <section id="lokalt" aria-labelledby="heading-lokalt">
          <h2 id="heading-lokalt">Vad som sparas i din webbläsare</h2>
          <p>Din senaste station, upptäcktsboken, ljudinställningar och språkval sparas enbart lokalt i din webbläsares <code>localStorage</code>. Du kan när som helst rensa dem i webbläsarens inställningar.</p>
        </section>
        <section id="natverk" aria-labelledby="heading-natverk">
          <h2 id="heading-natverk">Multiplayer, anteckningar och felrapporter</h2>
          <p>När du spelar uppkopplat delas din anonyma position i realtid med andra spelare i tunnelbanan via en WebSocket på <code>understockholm.com</code>. Positioner lagras endast i arbetsminne medan du är inne. Offentliga anteckningar du själv väljer att lämna i spelet visas för andra spelare; skriv inga personuppgifter där.</p>
          <p>Spelet skickar inga tredjepartsanalysskript. Cloudflare Workers hanterar IP-adresser tillfälligt för hastighetsbegränsning och skydd mot missbruk (återställs vid midnatt UTC). Frivilliga krasch- och prestandarapporter innehåller endast teknisk webbläsar- och felinformation.</p>
        </section>
        <section id="ansvarig" aria-labelledby="heading-ansvarig">
          <h2 id="heading-ansvarig">Personuppgiftsansvarig och kontakt</h2>
          <p>${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sverige). För frågor eller begäran om radering av en offentlig anteckning, mejla <a href="mailto:${SITE_META.contactEmail}">${SITE_META.contactEmail}</a>.</p>
        </section>`
      : `        <h1>Privacy Policy</h1>
        <p class="lead">Under Stockholm requires no account, sets no analytics or advertising cookies, and never sells or shares personal data.</p>
        <section id="local" aria-labelledby="heading-local">
          <h2 id="heading-local">Data stored locally in your browser</h2>
          <p>Your last station, discovery book progress, audio preferences and language choice are stored solely in your browser’s <code>localStorage</code>. You can clear them at any time in browser settings.</p>
        </section>
        <section id="network" aria-labelledby="heading-network">
          <h2 id="heading-network">Multiplayer, notes and error reports</h2>
          <p>While online, your anonymous position in the metro is shared in real time over a WebSocket on <code>understockholm.com</code> so players can see each other on platforms. Positions live in memory only while connected. Public station notes you voluntarily post are visible to other players; do not include personal data in notes.</p>
          <p>The site loads no third-party analytics or ad trackers. Cloudflare Workers uses hashed IP rate limits in memory/edge cache for abuse protection (reset at midnight UTC). Crash and frame-rate reports contain technical browser and stack-trace details only.</p>
        </section>
        <section id="controller" aria-labelledby="heading-controller">
          <h2 id="heading-controller">Data controller and contact</h2>
          <p>${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sweden). For privacy questions or removal of a public note, email <a href="mailto:${SITE_META.contactEmail}">${SITE_META.contactEmail}</a>.</p>
        </section>`);
  return renderPageShell({
    base, lang, svSlug, enSlug, title, description,
    imgAlt: title,
    jsonLd,
    mainHtml,
    footerLinks: guideFooterLinks(lang, isAbout ? 'about' : 'privacy'),
  });
}

function trustPageMarkdown(kind: 'about' | 'privacy', base: string, lang: Lang): string {
  const sv = lang === 'sv';
  if (kind === 'about') {
    return sv
      ? `# Om Under Stockholm & kontakt

> Gratis, öppet 3D-webbläsarspel i en stiliserad Stockholms tunnelbana, pendeltåg och Tvärbanan med 174 stationer och spökstationen Kymlinge.

- Utgivare: ${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sverige), ${SITE_META.publisherUrl}
- Skapare: ${SITE_META.authorName}, ${SITE_META.authorUrl}
- Kontakt: ${SITE_META.contactEmail}
- Källkod (MIT): ${SITE_META.repoUrl}
- Integritetspolicy: ${base}integritet/

Oberoende projekt, inte kopplat till SL eller Region Stockholm. Öppna data från Trafiklab GTFS Regional, OpenStreetMap, Copernicus DEM, SMHI och Open-Meteo.
`
      : `# About Under Stockholm & Contact

> Free, open-source 3D browser game set in a stylized Stockholm metro, commuter rail and Tvärbanan network with 174 stations and the ghost station Kymlinge.

- Publisher: ${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sweden), ${SITE_META.publisherUrl}
- Creator: ${SITE_META.authorName}, ${SITE_META.authorUrl}
- Contact: ${SITE_META.contactEmail}
- Source code (MIT): ${SITE_META.repoUrl}
- Privacy policy: ${base}en/privacy/

Independent project, not affiliated with SL or Region Stockholm. Uses open data from Trafiklab GTFS Regional, OpenStreetMap, Copernicus DEM, SMHI and Open-Meteo.
`;
  }
  return sv
    ? `# Integritetspolicy | Under Stockholm

> Inga konton, inga spårnings- eller reklamcookies och ingen försäljning av personuppgifter.

- Lokal lagring: senaste station, upptäcktsbok, ljud och språk lagras endast i webbläsarens localStorage.
- Multiplayer: anonyma spelarpositioner hålls endast i arbetsminne under pågående session.
- Hastighetsbegränsning: Cloudflare Workers begränsar anrop per IP-block för driftskydd och nollställer vid midnatt UTC.
- Ansvarig och kontakt: ${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm), ${SITE_META.contactEmail}.
`
    : `# Privacy Policy | Under Stockholm

> No accounts, no analytics or advertising cookies, and no sale of personal data.

- Local storage: last station, discovery book progress, audio and language preferences stay in your browser localStorage.
- Multiplayer: anonymous player positions are kept in memory only while connected.
- Abuse protection: Cloudflare Workers applies per-IP rate limits that reset at midnight UTC.
- Controller and contact: ${SITE_META.publisherLegalName} (org.nr ${SITE_META.publisherTaxId}, Stockholm, Sweden), ${SITE_META.contactEmail}.
`;
}

/** Builds all SEO, AI discovery, Markdown mirror, manifest and static guide assets for Vite. */
export function seoFiles(options: { base: () => string; lastMod: string }): Record<string, GeneratedFile> {
  const { base, lastMod } = options;
  const out: Record<string, GeneratedFile> = {
    'robots.txt': { type: 'text/plain; charset=utf-8', body: () => robotsTxt(base()) },
    '.well-known/security.txt': { type: 'text/plain; charset=utf-8', body: () => securityTxt(base()) },
    'sitemap.xml': { type: 'application/xml; charset=utf-8', body: () => sitemapXml(base(), lastMod) },
    'llms.txt': { type: 'text/plain; charset=utf-8', body: () => llmsTxt(base()) },
    'llms-full.txt': { type: 'text/plain; charset=utf-8', body: () => llmsFullTxt(base(), lastMod) },
    'index.md': { type: 'text/markdown; charset=utf-8', body: () => landingMarkdown(base(), 'sv') },
    'en/index.md': { type: 'text/markdown; charset=utf-8', body: () => landingMarkdown(base(), 'en') },
    'stationer/index.md': { type: 'text/markdown; charset=utf-8', body: () => stationsMarkdown(base(), 'sv') },
    'en/stations/index.md': { type: 'text/markdown; charset=utf-8', body: () => stationsMarkdown(base(), 'en') },
    'stationer/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'sv', lastMod) },
    'en/stations/index.html': { type: 'text/html; charset=utf-8', body: () => stationsHtml(base(), 'en', lastMod) },
    'om/index.html': { type: 'text/html; charset=utf-8', body: () => trustPageHtml('about', base(), 'sv', lastMod) },
    'om/index.md': { type: 'text/markdown; charset=utf-8', body: () => trustPageMarkdown('about', base(), 'sv') },
    'en/about/index.html': { type: 'text/html; charset=utf-8', body: () => trustPageHtml('about', base(), 'en', lastMod) },
    'en/about/index.md': { type: 'text/markdown; charset=utf-8', body: () => trustPageMarkdown('about', base(), 'en') },
    'integritet/index.html': { type: 'text/html; charset=utf-8', body: () => trustPageHtml('privacy', base(), 'sv', lastMod) },
    'integritet/index.md': { type: 'text/markdown; charset=utf-8', body: () => trustPageMarkdown('privacy', base(), 'sv') },
    'en/privacy/index.html': { type: 'text/html; charset=utf-8', body: () => trustPageHtml('privacy', base(), 'en', lastMod) },
    'en/privacy/index.md': { type: 'text/markdown; charset=utf-8', body: () => trustPageMarkdown('privacy', base(), 'en') },
    'en/manifest.webmanifest': { type: 'application/manifest+json; charset=utf-8', body: () => enManifest() },
  };
  for (const guide of ALL_GUIDES) {
    for (const lang of ['sv', 'en'] as const) {
      const slug = lang === 'sv' ? guide.svSlug : guide.enSlug;
      out[`${slug}index.md`] = { type: 'text/markdown; charset=utf-8', body: () => renderGuideMarkdown(guide, base(), lang) };
      out[`${slug}index.html`] = { type: 'text/html; charset=utf-8', body: () => renderGuideHtml(guide, base(), lang, lastMod) };
    }
  }
  return out;
}
