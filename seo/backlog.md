# SEO Backlog: Under Stockholm

Ordered by expected player sessions and AI visibility per hour of work.

## Shipped in this workspace (awaiting commit, push and `bun run deploy`)

1. **[DONE - LOCAL]** Synchronize station, line, route and rolling stock counts across `index.html`, `en/index.html`, `scripts/seo.ts`, `README.md` and `tests/seo.test.ts` (153 unique active stations: 100 metro + 54 commuter rail, Kymlinge, 4 lines, 11 routes, C20/C30/X60, Wikidata `Q211653` and `Q432773`).
2. **[DONE - LOCAL]** Fix `/stationer/` and `/en/stations/` directory: dynamic jump nav for all lines (including Pendeltåg 40/41/43 and 48), SL pink `#f266a6` accent, `TrainStation` vs `SubwayStation` JSON-LD types, `twitter:image:alt` and full guide footer links.
3. **[DONE - LOCAL]** Ship bilingual zero-JS guide pages `/kymlinge/` and `/en/kymlinge/`.
4. **[DONE - LOCAL]** Ship bilingual zero-JS guide pages `/natet/` and `/en/network/` (3D live Stockholm transit map).
5. **[DONE - LOCAL]** Ship bilingual zero-JS guide pages `/forarlage/` and `/en/driver-mode/` (C20 cab driver mode).
6. **[DONE - LOCAL]** Ship bilingual zero-JS guide pages `/konst/` and `/en/art-walk/` (20-station blue-line art walk derived from `sv.json`/`en.json`).
7. **[DONE - LOCAL]** Ship bilingual zero-JS guide pages `/pendeltag/` and `/en/commuter-trains/` (all 54 pendeltåg stations, X60 trains, Citybanan).
8. **[DONE - LOCAL]** Harden `*.workers.dev` testing host against indexation (`https://*.workers.dev/*` `X-Robots-Tag: noindex, nofollow` in `_headers`, Worker fallback in `worker/index.ts`, verified in `scripts/worker-check.ts`).
9. **[DONE - TELEMETRY]** Verified Google Search Console (`sc-domain:understockholm.com`: 938 clicks, 2.08k impressions, 45.1% CTR, avg pos 2.7, 2 indexed, 0 submitted sitemaps) and registered `aiseotracker` MCP in T3 Code.

## Next up (owner actions only)

10. **Deploy local `main` to `understockholm.com` and submit `sitemap.xml` in Search Console** (`owner` action via `bun run deploy`).
    - Publishes all 14 URLs, Markdown mirrors, `/llms-full.txt`, `*.workers.dev` noindex and `/feeds/*` + `/perf` noindex.
    - Submit `https://understockholm.com/sitemap.xml` in Search Console (open tab in Safari) and Bing Webmaster Tools.

11. **Directory and community distribution** (`owner` action, drafts in `seo/directories.md`).
    - Targets: itch.io, AlternativeTo, three.js showcase, Trafiklab, r/stockholm, r/sweden, Feber.se follow-up.
