# Metro design references

All geometry and canvas textures are generated at runtime. Reference photographs guide proportions, materials, signage and station identities; no photographs ship as assets.

## Reference set

- [Alstom: C20 Stockholm Metro](https://www.alstom.com/alstom-sweden): blue rounded cab fascia, inset black windscreen surround, silver sides, blue doors and short articulated sections.
- [C20 passenger-door placement study](https://www.diva-portal.org/smash/get/diva2%3A478710/FULLTEXT01.pdf): A/M/B sections with 2/3/2 door apertures per side (21 doors across three coupled units).
- [Classic C20 interior photograph](https://commons.wikimedia.org/wiki/File:Tunnelbana-C20-Interior.jpg): blue patterned seat pads, yellow grips, glass vestibule screens, gray inner doors, emergency columns and paired ceiling lights.
- [Stockholm escalator photographs](https://ilyabirman.net/meanwhile/all/stockholm-metro-tekniska-hogskolan-universitetet/): ribbed metal treads, steel balustrades, rounded black handrails, comb plates and transverse lighting.
- [SL: art along the blue line](https://sl.se/aktuellt/puls/utforska-konsten-langs-bla-linjen): blue-line station identities.
- [Kungsträdgården reference photographs](https://www.ecksplorer.com/blog/the-worlds-longest-art-gallery-riding-on-the-stockholm-tunnelbana): green vault, exposed stone, red and white edging, terrazzo and classical fragments.
- [T-Centralen ceiling photograph](https://commons.wikimedia.org/wiki/File:T-Centralen_ceiling.jpg): paired blue leaves on pale rock.
- [Rådhuset platform photographs](https://ilyabirman.net/meanwhile/all/stockholm-metro-radhuset/): terracotta sprayed rock, dark stone paving and pale name panels.
- [Fridhemsplan blue-line photographs](https://stockholmstunnelbana.blogg.se/2014/december/fridhemsplan-bla-linjen.html): muted stone, maritime display objects and suspended bird sculpture.

## Interpretation

The game is a playable interpretation, not a surveyed replica. Plans, pier placement, distances, exits and artworks are simplified.

- **Trains.** Coupled units are closed off cab-to-cab, as in reality. Blue and green lines run C20s; the red line (and every third blue-line train) runs C30s scaled to C20 length; commuter lines run X60s under an overhead line. Silverpilen reuses C20 geometry in unpainted aluminium rather than modelling the 1960s prototype stock.
- **Stations and hidden spaces.** Major inner-city stations, canopies and signature artworks follow reference photos and descriptions; many branch stations are free interpretations. Kymlinge (raw rock and work lamps) and the shelter under Rådhuset (sprayed concrete and bunks) are artistic interpretations.

## Visual review

Start `bun run dev`, open a URL below and click **Gå ner i tunnelbanan** (`freeze` pauses the timetable while keeping movement active). For full-network contact sheets, run `bun run shots` or `bun run tour`.

- Cab and Kungsträdgården: `/?debug&freeze&x=76&z=-2.8&yaw=1.19&t=20`
- T-Centralen: `/?debug&freeze&x=480&z=2.4&yaw=-1.57&t=20`
- Rådhuset: `/?debug&freeze&x=980&z=2.4&yaw=-1.57&t=20`
- Fridhemsplan: `/?debug&freeze&x=1480&z=2.4&yaw=-1.57&t=20`
- Interior: `/?debug&freeze&x=0&y=1.12&z=-6.6&yaw=-1.57&t=20`
- Interior detail: `/?debug&freeze&x=8&y=1.12&z=-6.6&yaw=-2.34&pitch=-0.2&t=20`
- Escalator entrance: `/?debug&freeze&x=76&y=1.12&z=1.18&yaw=-1.57&t=20`
- Night scrubber: `/?debug&x=20&z=1&yaw=1.3&clock=03:10`
- Snow at exit: `/?debug&x=117&y=13.1&z=1&yaw=-1.57&pitch=0.12&t=20&weather=snow`
- Busker: `/?debug&x=608.5&y=13.1&z=17&yaw=3.3&t=20`
- Shelter: `/?debug&x=880&y=-6&z=0&yaw=-1.2&t=20`
- Kymlinge: `/?debug&x=5090&y=1.1&z=-2&yaw=-1.9&t=20`
- Solna centrum: `/?debug&x=3480&z=2.4&yaw=-1.57&t=20`
- Huvudsta (Hjulsta branch): `/?debug&x=8480&z=2.4&yaw=-1.57&t=20`
- Red and green lines: `/?debug&x=530&y=7.1&z=33&yaw=1.35&t=20`
- Kiosk: `/?debug&x=120&y=13.1&z=-1&yaw=-0.75&t=20`
- Lucia: `/?debug&clock=2026-12-13T08:00&x=505&z=0.5&yaw=-1.57`
- Night track work: `/?debug&clock=2026-09-23T03:10`
- Screensaver: `/?debug&t=200&screensaver`
