# 3D Network View

A live 3D view of Stockholm's metro and commuter rail in `src/network/`, opened via `?natet` or **Se hela nätet** on the landing page and pause menu.

## What it shows

- **Lines at real depth.** Every metro and pendeltåg line renders as a glowing tube beneath Stockholm's real terrain (Copernicus DEM) and buildings (OpenStreetMap). Vertical scale stretches 10x from afar, drops to 2x close up, and toggles to true scale with *Sann skala*.
- **Cross-section.** Four clipping planes cut a notch in front of the focus point, exposing the ground profile and passing tunnels (*Genomskärning* toggles it).
- **Live trains and players.** Trains render as glowing points with fading trails using the same timetable or live SL feed as the game. Online players appear as fireflies, and stations pulse with their ridership.
- **Time scrubber.** Scrub through any time of day or play a full day in a minute, watching rush hours pulse and the night shutdown empty the lines.
- **Geography to schematic.** One slider morphs smoothly between true Stockholm geography and the schematic SL map in the vertex shader.
- **Generative sound.** Every departure triggers a soft synthesized note pitched by line and panned by position.
- **Dive in.** Click a station to drop in and start playing directly on its platform, or plan a trip between two stations with *Res från* and *till*.

## Long-exposure posters

**Dagens exponering** renders every run of any chosen date as a single long-exposure photograph: bright along the trunk, faint on outer branches, dark through the night break.

- Because the timetable is a pure function of time, any past or future date renders immediately with no simulation, capturing weekday/weekend schedules, summer service, Silverpilen and disruptions.
- Drawn in Canvas 2D with additive blending and log tone mapping, in either schematic or geographic view.
- Exports as a print-sized PNG (with date, run count, train-kilometers and first/last departure) via download or the Web Share API.

## Modules

Lazy-loaded via dynamic `import()` so the landing page bundle stays free of three.js:

- `src/network/data.ts` and `geo.ts`: station coordinates, depths, schematic positions and coastline (no three.js, checked by `tests/network.test.ts`).
- `src/network/terrain.ts` and `surface.ts`: Copernicus DEM ground mesh (`terrain.json`), OpenStreetMap building tiles (`city/`) and cross-section cut.
- `src/network/view.ts`: 3D scene, instanced trains and stations, shader morph, orbit controls, audio and dive transition.
- `src/network/exposure.ts`: Canvas 2D long-exposure poster renderer.

## Not built yet

- Seamless single-canvas flight straight into a train seat without reloading the renderer.
- Flying back out from the game into the network view on `Esc`.
- Showing today's long-exposure image on the landing page.
