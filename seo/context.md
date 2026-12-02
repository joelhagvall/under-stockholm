# SEO Context: Under Stockholm

Last updated: 2026-12-01

## Product
- **Name:** Under Stockholm (`index.html`, `package.json`)
- **Official URL:** `https://understockholm.com/` (Swedish default) and `https://understockholm.com/en/` (English) (`wrangler.jsonc`, `scripts/seo.ts`)
- **One-line pitch:** Free, open-source 3D first-person browser game set in a stylized Stockholm metro and commuter rail network, running live SL departures with no account or download (`README.md`, `index.html`).
- **Primary conversion:** Player launches into the browser game (`#start` "Gå ner i tunnelbanan" / "Go down to the metro", `#tour`, `#network` / `?natet`, `#life` / `?liv`, or direct station launch `?station=<Name>`) (`index.html`, `src/main.ts`).
- **Price and access:** Free (`isAccessibleForFree: true`, `price: 0 SEK`), MIT open-source code (`LICENSE`), no login, no install, desktop/mobile/tablet/gamepad, PWA installable (`index.html`, `README.md`).
- **Creator and publisher:** Joel Hägvall (`https://joelhagvall.com/`), Hägvall Labs AB (`https://hagvall-labs.com/`, org.nr `559598-0110`, Stockholm) (`scripts/seo.ts`).
- **Disclaimer:** Independent fan project, not affiliated with or endorsed by SL, Region Stockholm, Sveriges Radio or SMHI (`README.md`).

## Verified Network Numbers (Source: `scripts/station-data.ts` reading `src/game/line.ts`)
- **Unique active stations:** 153 (100 metro + 54 commuter rail; Farsta strand is served by both the green metro line and commuter rail)
- **Ghost station:** 1 (Kymlinge, on Blue Line route 11 between Hallonbergen and Kista; reached via Silverpilen or on foot through the tunnel)
- **Total stations in game:** 154 (153 active + Kymlinge)
- **Lines (player-facing):** 4 (Blue, Red, Green metro lines + Commuter trains / Pendeltåg; modeled as 5 entries in `NETWORK.lines` because route 48 Gnesta is separate)
- **Routes:** 11 (Metro: 10, 11, 13, 14, 17, 18, 19; Commuter rail: 40, 41, 43, 48)
- **Rolling stock:** SL C20 and C30 (metro), SL X60 (commuter rail under overhead line), plus Silverpilen ghost train (`README.md`, `src/game/layout.ts`, `src/game/silverpilen.ts`)
- **Deepest escalator:** Västra skogen (33 m escalator rise) (`docs/FEATURES.md`, `scripts/station-data.ts`)
- **Live data feeds (proxied via Cloudflare Worker relay, never polled directly by browsers):** Trafiklab GTFS Regional realtime and static (SL live trains), SL Transport/Deviations (disruptions and broken escalators), Open-Meteo (Stockholm weather), SMHI (county warnings), Sveriges Radio P4 Stockholm (carriage newspaper headlines) (`README.md`, `worker/index.ts`).
- **Map data (bundled locally, never requested from OSM at runtime):** OpenStreetMap buildings and street exits, Copernicus DEM GLO-30 terrain (`AGENTS.md`, `README.md`).
- **Audio compliance note:** Recorded Utrop C20 voice clips are local-only and NEVER deployed (`RECORDINGS=0` on `bun run deploy`); live builds use procedural Web Audio, browser Swedish speech synthesis, and CC0/public-domain human foley (`AGENTS.md`, `vite.config.ts`).

## Repo SEO Architecture
- **Framework:** Vite 8 + TypeScript + three.js + Rapier WASM, hosted on Cloudflare Workers + Static Assets (`vite.config.ts`, `wrangler.jsonc`).
- **Landing pages:** `index.html` (SV) and `en/index.html` (EN). Static imports from `src/main.ts` into `src/game/` are forbidden; gzip budgets enforced by `scripts/check-budgets.ts` (Landing JS <= 6 kB, Landing CSS <= 5 kB).
- **Generated SEO and static content pages:** `scripts/seo.ts` (loaded by `vite.config.ts`) emits `robots.txt`, `sitemap.xml`, `.well-known/security.txt`, `llms.txt`, `llms-full.txt`, Markdown mirrors (`index.md`, `en/index.md`, `stationer/index.md`, `en/stations/index.md`, `kymlinge/index.md`, `en/kymlinge/index.md`), `en/manifest.webmanifest`, and static zero-JS HTML pages (`/stationer/`, `/en/stations/`, `/kymlinge/`, `/en/kymlinge/`).
- **Headers and noindex:** `vite.config.ts` emits `_headers` using `server/headers.ts` plus `Link: <...llms.txt>; rel="describedby"`. `worker/index.ts` attaches `X-Robots-Tag: noindex, nofollow` to all relay and feed endpoints (`/feeds/*`, `/ghosts`, `/notes`, `/perf`, `/errors`).
- **Quality gate:** `bun run check --web` runs `tsc --noEmit`, `bun test` (including `tests/seo.test.ts` and `tests/i18n.test.ts`), `vite build`, `scripts/check-budgets.ts`, `scripts/worker-check.ts`, `scripts/startup-check.ts`, Lighthouse (floor: Performance 100, Accessibility 100, SEO 100, Best Practices >= 90) and pa11y (0 errors) on every public HTML page (`scripts/check.ts`).

## Audience Segments
1. **Stockholm commuters and locals (SV):** Curious about their own station, Kymlinge/Silverpilen folklore, live train map, nostalgic 1975 mode, art walk.
2. **Transit and rail enthusiasts (SV + EN):** Interested in accurate station depths, C20/C30/X60 trains, ATC driver mode, real-time GTFS feeds, 3D cutaway map.
3. **Web game and WebGL/creative-coding readers (EN + SV):** Interested in no-engine three.js + Rapier procedural 3D games playable instantly in the browser.

## Competitors and SERP Neighbours (Verified 2026-12-01 via live web search)
| Site / Project | Category | Queries where they appear |
|---|---|---|
| Tunnelbana: Build Stockholm (itch.io / galaxy.click) | Browser incremental/strategy metro builder | "Stockholm metro simulator", "Stockholms tunnelbana spel" |
| Metroguessy (`metroguessy.com`) | Browser daily Stockholm station photo puzzle | "Stockholm metro game" |
| Stockholm Subway Simulator (Roblox) | 3D train driving on Roblox (client required) | "Stockholm subway simulator", "Stockholms tunnelbana spel" |
| SL Live Map (`sl-map.gunnar.se`) | Browser live SL transit map | "SL live map", "Stockholm metro live trains browser", "pendeltåg karta" |
| Stockholm Transit Live (`stockholmtransit.live`) | Browser live SL map | "Stockholm metro map live trains browser" |
| STHLM Metro (`sthlm-metro.com`) | Interactive metro map and departure boards | "Stockholm metro map browser" |
| Stockholm Metro X-Ray (`*.lovable.app`) | 3D underground station/live map visualization | "Stockholm metro 3D map" |
| RailsMaps (`railsmaps.com`) | Interactive vector metro map | "Stockholm metro map" |
| Kynerd (`kynerd.net`), Wikipedia, YouTube | Kymlinge and Silverpilen history/urbex | "Kymlinge spökstation", "Silverpilen tunnelbana" |

## Connected vs Missing Data Sources
- **Available now:** Full codebase, live HTTP checks against `https://understockholm.com/`, headless Chrome/Lighthouse/pa11y, web search grounding, **Google Search Console (`sc-domain:understockholm.com`, verified via DNS TXT)** read via logged-in Safari (3-month baseline Oct 6 to Nov 29, 2026: 938 clicks, 2,080 impressions, 45.1% CTR, avg position 2.7, 2 indexed pages, 0 submitted sitemaps), and **`aiseotracker` MCP** registered in T3 Code (`https://aiseotracker.com/api/agent/mcp`, OAuth sign-in required to run scans; paid scan $49 one-time / $79 per month).
- **Missing (flag in reports, never guess):** Ahrefs/DataForSEO (keyword search volumes, KD, clean referring domains), Cloudflare analytics token (optional via `bun run logs` with `CF_OBS_TOKEN`), active `aiseotracker` OAuth session if paid AI scan is wanted.
