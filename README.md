# Under Stockholm

**Stockholm's whole metro and commuter trains in your browser: walk the platforms, ride the trains, all 100 metro stations and all 54 pendeltåg stations.**

<p align="center">
  <img src="docs/under-stockholm.webp" width="960" alt="A train pulls into T-Centralen under the blue vines, the carriage between stations, a red line train at Gamla stan in the open air, and the whole network as lines of light from above">
</p>

Every visitor shares the same timetable, and trains follow SL's live metro and commuter rail. Change lines at T-Centralen, feel Stockholm's real weather at the exits, find Kymlinge, or drive a C20 yourself. TypeScript, three.js and Rapier, no game engine.

A [Hägvall Labs](https://hagvall-labs.com/) game by [Joel Hägvall](https://joelhagvall.com/).

## Play

Play at [understockholm.com](https://understockholm.com/), or run it locally:

```bash
bun install
bun run dev
```

Open http://localhost:5180 and click **Gå ner i tunnelbanan** (or **English** at the top). Three other modes sit on the same page:

- **Se en tur** jumps through rush hour, snow, Lucia, 1975, Silverpilen and Kymlinge until you take over.
- **Se hela nätet** shows every line at its real depth under Stockholm, with every train as a point of light ([NETWORK.md](docs/NETWORK.md)).
- **Ett liv på blå linjen** is one ride from Kungsträdgården to Akalla where every station is a stretch of years, 1975 to 2050.

Phones (thumbstick and touch drag) and gamepads work without a keyboard. Controls are in [GAMEPLAY.md](docs/GAMEPLAY.md).

Locally every line runs on the game's timetable. For live SL trains, add a GTFS Regional Realtime and Static key from [Trafiklab](https://www.trafiklab.se/) to `.env.local` as `TRAFIKLAB_RT_KEY` and `TRAFIKLAB_STATIC_KEY`. Hosting and feeds are in [DRIFT.md](docs/DRIFT.md).

## Highlights

- **The whole network.** All 100 metro stations on three lines and seven routes, Kymlinge, plus all 54 pendeltåg stations with X60 trains under an overhead line and walkways to the metro.
- **Real SL trains.** Live departures and destinations drive the trains; Silverpilen, the silver ghost train, still slips in between.
- **Stockholm, right now.** Unix time keeps every visitor on the same clock, with live weather at the exits, seasonal details and the weekday night shutdown.
- **Pure-function timetable.** Every train's position, speed and doors derive from the clock, so trains cannot collide.
- **Drive it.** Press `K` for a C20 cab with master controller, ATC braking curve and a stopping score.
- **Hidden places.** Staff corridors, a civil defence shelter under Rådhuset, a time machine to 1975 and a discovery book.
- **The small stuff.** Snus on a bench, a sneeze and a "prosit", bottle bags clinking on Fridays. Full list in [FEATURES.md](docs/FEATURES.md).

## Stack

- [Bun](https://bun.sh), [Vite](https://vite.dev), TypeScript
- [three.js](https://threejs.org) for rendering (WebGL), lazy-loaded on entry
- [Rapier](https://rapier.rs) (`@dimforge/rapier3d`) for physics, lazy-loaded on entry
- Procedural geometry, canvas textures, baked lighting and Web Audio synthesis. Announcements use the browser's Swedish voice; a sneeze, a sigh and clinking bottles are public domain and CC0 clips.

See [FEATURES.md](docs/FEATURES.md#project-structure) for the directory layout and [DESIGN.md](docs/DESIGN.md) for visual references.

## Development

| Script | What it does |
| --- | --- |
| `bun run dev` | Dev server with hot reload and local relay |
| `bun run build` | Type-check, build to `dist/` and check size budgets |
| `bun run typecheck` | Type-check only |
| `bun run serve:prod` | Serve `dist/` with gzip on port 4173 |
| `bun test` | Unit tests |
| `bun run check` | Quality gate against floors and `perf/baseline.json` (`--quick`, `--smoke`, `--perf`, `--web`) |
| `bun run release` | Full quality gate with `RECORDINGS=0` |
| `bun run deploy` | Deploy to understockholm.com after a passing release gate (`--dry-run`, `--landing`) |
| `bun run mem` / `fps` / `load` | Headless Chrome leak, frame rate and load-time checks |

URL flags: `?debug` skips pointer lock and exposes `window.__us`; `?natet`, `?liv` and `?debug&stromavbrott` jump straight into modes. Details in [FEATURES.md](docs/FEATURES.md#debug-and-the-relay).

## Roadmap

- The great departure: thousands of players on the same platform on New Year's Eve
- The extension: Barkarby and Nacka under construction at the ends of the blue line
- 2050: the other direction of the time machine, driverless trains behind glass doors
- Curved tunnels in the game (the network view has them)
- More exits, and more of the city up on the street

More ideas in [IDEAS.md](docs/IDEAS.md).

## Data and credits

Live feeds go through the relay ([DRIFT.md](docs/DRIFT.md)), once per interval for all players. Browsers never call external APIs directly.

| Source | Used for | Licence |
| --- | --- | --- |
| [SL](https://www.trafiklab.se/api/our-apis/sl/) via Trafiklab: Transport and Deviations | Live departures, disruptions, broken escalators | SL's open data terms |
| [Trafiklab GTFS Regional](https://www.trafiklab.se/api/gtfs-datasets/gtfs-regional/), Samtrafiken | Live trains on the metro and commuter trains | CC0 1.0 |
| [Open-Meteo](https://open-meteo.com/) | The weather at the exits | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [SMHI](https://www.smhi.se/) | Weather warnings for Stockholm County | SMHI's open data terms, source named in the game |
| [Sveriges Radio](https://www.sverigesradio.se/), P4 Stockholm | Headlines in the game's newspapers | [SR's API terms](https://www.sverigesradio.se/artikel/api-villkor) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors | Buildings round open-air stations, streets out of exits, city in the network view | [ODbL](https://opendatacommons.org/licenses/odbl/) |
| [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) | Ground heights in the network view | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA, all rights reserved |
| Albert Guillaumes' [station plans](http://stations.albertguillaumes.cat/) | Placement of halls, inclined lifts and passages | Reference only, no drawings in the repository |
| Wikimedia Commons and Freesound | Sneeze, sigh and clinking bottles | Public domain and CC0 ([sources](public/audio/sfx/README.md)) |

Map data in `src/game/world/osm/`, `src/network/city/` and `src/network/terrain.json` is fetched by `scripts/osm*.ts` and `scripts/terrain.ts`. Built with [three.js](https://threejs.org) (MIT) and [Rapier](https://rapier.rs) (Apache 2.0).

## Disclaimer

A fan project. Not affiliated with or endorsed by SL, Region Stockholm, Sveriges Radio or SMHI.

## License

The code is MIT ([LICENSE](LICENSE)). It does not cover SL's or Region Stockholm's names and marks, nor the third-party data above. The recorded C20 announcements are not in the repository ([why](public/audio/README.md)).
