# Features

Overview in [README.md](../README.md); controls in [GAMEPLAY.md](GAMEPLAY.md); visual references in [DESIGN.md](DESIGN.md).

[The network](#the-network) · [Live Stockholm](#live-stockholm) · [The service](#the-service) · [The platform](#the-platform) · [The train](#the-train) · [Places to find](#places-to-find) · [Beyond the platform](#beyond-the-platform) · [How it is built](#how-it-is-built) · [Project structure](#project-structure)

## The network

- **The whole metro.** All 100 SL metro stations across three lines and seven routes (blue 10/11, red 13/14, green 17/18/19), plus Kymlinge, the station that never opened, and the locked connecting track between the green and blue lines near Fridhemsplan.
- **Commuter trains (pendeltåg).** All 54 stations across routes 40 (Uppsala C to Södertälje centrum via Arlanda), 41 (Märsta to Södertälje centrum), 43 (Bålsta to Nynäshamn) and 48 (Gnesta). X60 trains run under an overhead catenary (rigid conductor rail underground), with glass platform screen doors at Citybanan's Stockholm City and Odenplan, and walkways linking Stockholm City, Odenplan, Sundbyberg and Farsta strand to the metro.
- **Real station depths and layouts.** Each underground station sits at its real depth (30 m escalators at Kungsträdgården, Husby and Duvbo; 33 m at Västra skogen). Ticket halls, multiple entrances, long passages, under-track suburban halls and inclined lifts (*snedbanehissar*) follow each station's plan.
- **Shared and stacked stations.** T-Centralen, Gamla stan and Slussen are shared across the red and green lines for cross-platform transfers. T-Centralen's red and green platforms sit on two stacked levels, one per direction, linked by stairs through the upper island. Walkways join the blue line at T-Centralen (*Blå gången*) and Fridhemsplan.
- **Open-air stretches and Riddarfjärden.** Above-ground stations feature real canopy types and colours, viaducts, rock cuttings, OpenStreetMap building footprints, real sun position, rain and snow. Between T-Centralen and Slussen, trains cross Riddarfjärden in daylight past Gamla stan, Riddarholmen, Centralbron and the City Hall tower.
- **Station art.** Every station has its own generated look after photos and descriptions: Kungsträdgården's green vault and terrazzo, T-Centralen's blue leaves, Rådhuset's terracotta rock, Stadion's rainbow, Tekniska högskolan's dodecahedron, Hötorget's neon loops, Bagarmossen's glass band, Solna centrum's red sky and forest, Hallonbergen's drawings and open-air platform sculptures.
- **Streaming world.** Layout, colliders and zones initialize behind the loading screen; stations and tunnels build lazily as you approach and evict behind you.

## Live Stockholm

- **Live SL trains.** All five lines follow SL's real departures and destinations from Trafiklab's GTFS Regional feeds (polled every 15 s by the relay), falling back cleanly to the game's timetable when a line lacks coverage or the feed is down. Silverpilen still slips through gaps between real trains on the blue line.
- **Real Stockholm time.** Unix time keeps every visitor on the same clock. Weekday nights (01:00 to 05:00) end service in the east turnback, dim the lights, stop escalators and run a floor scrubber on the platform; weekends run all night. Crowding follows rush hours and the summer timetable.
- **Real streets above every exit.** Underground exit stairs climb to the real street around that entrance using OpenStreetMap footprints, street names, squares, parks, water and trees, with windows lighting up at dusk and snow settling on the ground.
- **Live weather and facilities.** Sun position and weather from Open-Meteo (through the relay) drive snow, rain, wet footprints, umbrellas and winter coats. Out-of-order escalators reported in SL deviations stand still in the game too.
- **Power cuts.** A few times a year on date-seeded days, power fails for 4 to 7 minutes for everyone at once. Trains coast to a stop on a shared warped clock (`powerCut.ts`), emergency lights and phone torches come on, and service resumes together.
- **Calendar and seasons.** Broken escalators, Friday clinking bottle bags, Cinnamon Bun Day (October 4), August crayfish hats and lanterns, advent trees and stars, Lucia processions (December 13), New Year fireworks, June student caps, weekend-night singers, summer heat, autumn leaves and winter mist and fogged windows.

## The service

- **Rolling stock.** Three-unit C20 trains (renovated interior on modern runs; classic 1975 interior in the time machine and Silverpilen), C30 trains on the red line and every third blue-line service, and X60 trains on pendeltåg.
- **Pure-function timetable.** Each route runs a deterministic loop from the clock, so trains cannot collide and departure boards derive directly from it. Station dwell scales with station ridership (about 12 s in the suburbs to 30 s at T-Centralen and Slussen).
- **Tunnels and wind.** Block signals turn red behind trains, points clunk in turnbacks, green signs mark cross-passage emergency exits, occasional "Ej i trafik" trains pass without stopping, and weeknight track-work crews grind joints under flashing beacons. Approaching trains push headlights, piston wind and skidding newspapers ahead of them.
- **Web Audio and speech.** Synthesized tunnel rumble, motor whine, chimes, door warnings and footsteps, plus Swedish browser speech for announcements and optional nearby voices.

## The platform

- **Used stations.** Trodden chewing gum, snus tins, stickers, daily rotating posters, lost cat notices, a Rådhuset clock two minutes fast, one flickering fluorescent tube per station and amber departure boards with last-train notices.
- **Platform and hall life.** Booth attendants, street paper vendors, kiosks selling steaming coffee and buns, buskers (T-Centralen accordionist, Kungsträdgården saxophonist), pigeons, a trackside rat, phone talkers, can collectors, farewells, sprinters chasing closing doors, and escalator etiquette (stand right, walk left, or get an annoyed "ursäkta").
- **Lost property.** Forgotten items and a ringing phone appear around stations, collect into a 5-slot bag and pay a finder's reward at any ticket booth, tracked in a collection view in the pause menu.
- **The regulars.** Twelve named commuters (plus one at every other station) with weekday routines, favourite seats, sick days, July holidays, haircuts, casts and a pregnancy that becomes a pram. Repeated encounters earn a nod and eventually a "god morron".
- **Rush hour in the City passage.** The 150 m passage toward commuter trains packs with ~200 simulated commuters at rush hour. Elbow past with `E`, or punch with `Q` until guards escort you back to the hall.
- **The street preacher.** A fictional character near T-Centralen's gates who chases you down escalators and onto trains unless you outrun her or take a leaflet.

## The train

- **Inside the carriage.** Rolling cans, today's newspaper with real P4 Stockholm headlines (or 1975 news in 1975), a front cab window into the tunnel, passing graffiti, sweeping tunnel lamps, dark-glass reflections, muffled exterior sound when doors close, hi-vis school trips, the Swedish silent seat rule, and a pullable emergency brake (local detour only).
- **Driver mode.** Press `K` (or use the pause menu) to drive a practice C20 with master controller, ATC braking curve, doors and a stop-board accuracy score.

## Places to find

- **Staff areas and shelter.** Service corridors into turnback caverns, T-Centralen's staff room, a staff key that opens alarmed exits, shared fixed-phrase notes on staff boards and a civil defence shelter deep under Rådhuset (blast lock, bunks for 480, command room, hand-cranked filter room).
- **Kymlinge, Silverpilen and the ghost walk.** Follow five clues from T-Centralen to Kymlinge. Once an hour, Silverpilen stops at one station and runs silently to Kymlinge; riding past Kymlinge loops you back to Kungsträdgården at 05:00. A lantern at Kymlinge starts the 1977 night watchman's ghost walk, restarting the stopped clock at the end.
- **Tickets, inspectors and guard duty.** Tap in with your SL card (or contactless fallback) or jump the gates; inspectors fine 1 850 kr without a ticket. You can also go on duty as a security guard from the pause menu to answer radio calls nearby.
- **Art walk, 1975, discovery book and showcase.** Plaques on every platform read aloud station art stories; a time machine switches to 1975 (green trains, split-flap boards, period posters); the discovery book tracks hidden moments and hints at the rest; *Se en tur* jumps through eight showcase scenes.
- **Other players.** Nearby visitors appear as faint ghosts riding the same trains (toggled with `G`), sharing only anonymous positions.

## Beyond the platform

- **3D network view (`?natet`).** Every line at its real depth under Stockholm's DEM terrain and OSM buildings, live trains, cross-section cut, time scrubber, schematic morph, generative sound and print-size long-exposure day posters. See [NETWORK.md](NETWORK.md).
- **A life on the blue line (`?liv`).** A three-minute ride from Kungsträdgården to Akalla where each station spans the years 1975 to 2050, with ageing passengers, trains and posters.

## How it is built

- **Rendering.** Procedural geometry and canvas textures with vertex-baked point lighting so each station draws in a handful of draw calls. Open-air sections scale baked sky light at runtime with sun position. Adaptive resolution keeps frame rates smooth, with retro pixel mode (`P`) and a 30 fps *Batteriläge* option.
- **Physics.** Rapier kinematic character controller with static colliders focused near the player.
- **Two languages, one world.** Menus, prompts, captions and the discovery book switch live between Swedish and English; in-world signs, boards and speech stay Swedish.
- **Persistence and PWA.** Saves last position (*Fortsätt där du var*), discoveries, settings, bindings and card state locally; installable via web app manifest.

## Project structure

```
index.html, en/index.html   Bilingual landing pages
docs/                       Documentation and README clip
src/
  main.ts                   Tiny landing entry; lazy-loads game and network view
  landing/                  Live line map and shared line metadata (no three.js)
  game/
    boot.ts                 Game setup, main loop, HUD wiring and live train state
    lines/                  Red, green and commuter line definitions, themes and canopies
    gfx/                    Mesh builder, light baking, textures, painted vaults, signs, posters
    world/                  Stations, tunnels, canopies, walkways, OSM streets, Kymlinge, service rooms
    i18n/                   Swedish and English text tables
    *.ts                    Domain modules (clock, timetable, routes, realService, silverpilen,
                            weather, audio, driver, fares, regulars, powerCut, life, ghosts, etc.)
  network/                  3D network view, DEM terrain, OSM city tiles and long-exposure posters
server/                     Bun dev/prod relay and shared Worker logic (pose, feeds, GTFS, limits, headers)
worker/                     Cloudflare Worker entrypoint plus hub and feeds Durable Objects
scripts/                    Build, quality gates (check, fps, mem, load), OSM/DEM fetchers, SEO and deploy
tests/                      Unit and integration tests
```

## Adding a station

Stations are data entries in `src/game/line.ts` (blue) or `src/game/lines/` (red, green, commuter), mirrored in `src/landing/lines.ts` (`tests/line-map.test.ts` checks they match). World geometry, tunnels, timetables, signage and departure boards generate automatically from station metadata (`map`, `riders`, `sl`, `rise`, `halls`, `open`, `shared`, `stacked`, `theme`).

## Debug and the relay

Add `?debug` to skip pointer lock and expose `window.__us` (`goto(i)`, `kymlinge()`, `summonSilverpilen()`, `drive()`, `setWeather(kind)`, `lifeScene(i)`, `step(s, rate)`, `info()`, writable `time`). URL params: `t=<sec>`, `clock=HH:MM` (or ISO), `weather=snow|rain|sleet|cloudy|clear`, `silverpilen`, `stromavbrott`, `liv`, `freeze`, `touch`, `tidtabell`. Under `?natet&debug`, `window.__net` exposes `step` and `dive`.

In development, `bun run dev` starts `server/ghosts.ts` and proxies `/ghosts`, `/feeds`, `/notes`, `/perf` and `/errors` on the same origin. In production, the Cloudflare Worker serves the same paths ([DRIFT.md](DRIFT.md)). Override with `VITE_GHOSTS_URL=wss://<host>/ghosts` or disable with `VITE_GHOSTS_URL=off`. Staff board notes are assembled from fixed phrases in `src/game/notePhrases.ts` and moderated via `DELETE /notes/:id` with `Authorization: Bearer $NOTES_ADMIN_TOKEN`.
