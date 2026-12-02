# Ideas

Unbuilt ideas for Under Stockholm, not prioritized. Rough sizes:

- `S` small: data, texture, sound or small addition to an existing system.
- `M` medium: new module, figure behaviour or interaction.
- `L` large: new geometry system, server work or core timetable change.

## Station life and Stockholm behaviour

- `S` **Running for the last train.** People sprint down the escalator as the last departure nears.
- `S` **Kista in the morning.** Commuters with access badges on lanyards and laptop backpacks.
- `S` **Security guards.** Late on weekend nights, two guards patrol the platform.
- `M` **Derby day in Solna.** Supporters in scarves sing on trains toward Solna centrum while police stand on the platform, on date-derived match days.
- `S` **The fare dodger.** Someone slips through the gate right behind you.
- `S` **The inspector warning.** A passenger checks their phone and whispers "kontrollanter på Fridhemsplan", matching real inspector positions in `fares.ts`.
- `S` **The bag on the seat.** Someone puts a bag on the empty seat beside them and moves it with a sigh as the carriage fills (`carriageLife.ts`).
- `S` **Standing by the doors.** Commuters cluster by the doors despite free seats further in.
- `S` **Free newspapers.** Read copies of an unbranded free morning paper pile up on seats (`wind.ts`).

## Atmosphere and seasons

- `S` **Silverpilen drains the station.** Fluorescent tubes dim in a moving sphere around her (`torchify` in `powerLights.ts`), station audio fades out and passengers stare at their phones, except the waving child.
- `S` **The piston wind carries the season.** Trains exiting open-air tunnels blow snowflakes in winter, birch leaves in autumn and poplar fluff in June (`wind.ts`, `weather.ts`).
- `S` **Advent candlesticks in windows.** Lit suburban and street windows display seven-bulb candlesticks and paper stars in December (`street.ts`, `outdoor.ts`).
- `S` **Gravel on the stairs.** Gritty entrance floors and stairs when icy outside (`weather.ts`).
- `S` **Kungsträdgården seasons.** Skates over shoulders for the winter ice rink (Dec to Feb), cherry blossom petals and tourists in April, unbranded flags and banners on May 1.
- `S` **Swedish calendar days.** Easter witches (Maundy Thursday), Walpurgis bonfires (Apr 30), semlor boxes (Shrove Tuesday), midsummer herring and wreaths, Tjugondag Knut stripped trees (mid-Jan), Pride flags (early Aug), marathon medals and foil blankets (early June), end-of-school flowers (mid-June), December Friday Christmas parties, and the quiet Kalle Anka hour (Christmas Eve 15:00 to 16:00).
- `S` **All Saints' Day.** Green line trains toward Skogskyrkogården fill with candles and lanterns, the open-air station glows at dusk, and the regular with flowers is among them (`calendar.ts`, `festivities.ts`, `regularLife.ts`).

## More of the metro and live data

- `M` **The extension.** Construction walls reading "Här bygger vi ut tunnelbanan" at Akalla (toward Barkarby) and Kungsträdgården (toward Nacka), with night blasting sirens.
- `M` **Stopped for a signal fault.** During disruptions, trains occasionally stop in the tunnel with a "Vi står still på grund av signalfel" announcement (`emergencyBrake.ts`, `disruptions.ts`).
- `M` **Replacement buses.** Summer track closures that shorten routes and post replacement-bus signs.
- `M` **Real crowding per train.** Use live SL crowding data (where available) instead of yearly station averages so delayed trains arrive packed.
- `M` **Kymlinge's real passing times.** Keep Kymlinge timing points from `server/gtfs.ts` as a pseudo-site so Kymlinge's dusty board flickers on with live line 11 pass-through times.

## Things to do and bigger ideas

- `S` **The travel diary.** Pause-menu travel card tracking kilometres ridden, stations visited, most common departure, longest ride, late nights and first Silverpilen sighting.
- `S` **The strip ticket.** In 1975 (`era.ts`), get a paper strip ticket stamped at the booth instead of tapping a card.
- `S` **Board any light.** Click a train on the landing map or a firefly in the network view to spawn directly aboard that exact service.
- `S` **Silverpilen, once.** A once-a-year unannounced route revealed live by the relay only as it starts, becoming a shared event for everyone online.
- `S` **Silverpilen in the dark.** During power cuts, while regular trains stand frozen on `cutClock`, Silverpilen glides silently past torch-lit platforms.
- `S` **Silverpilen takes the absent.** When a named regular is off sick (`regularDay().why === 'sick'`), one of Silverpilen's riders wears their look; the next day they return tired and remembering nothing.
- `M` **Memories on the wall.** Fixed-phrase memories pinned to spots on platforms and benches via the relay, with reporting and per-spot caps.
- `M` **2050.** A third era in `era.ts` alongside 1975 and now: driverless trains, platform screen doors, the Nacka branch and yellow line, digital ad screens and synthetic announcements.
- `L` **The great departure.** A live New Year's Eve event (23:50) where everyone online crowds onto one platform and rides a midnight countdown train into Kungsträdgården with fireworks overhead (requires sharded Durable Objects, see [DRIFT.md](DRIFT.md)).
