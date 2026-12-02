# Hosting

Under Stockholm runs on Cloudflare Workers Paid ($5/month plus usage) with daily request caps so traffic spikes cannot create runaway bills.

## What runs where

| Part | Where | Limits | Scaling path |
| --- | --- | --- | --- |
| Game (`dist/`) | Worker static assets | Free, unlimited | Same |
| Other players, notes, clock, `/perf`, `/errors` | Worker + hub Durable Object (`worker/hub.ts`) | Daily caps (`GHOST_BUDGET`: 1,000,000; `DATA_BUDGET`: 100,000) and per-address daily shares; pauses until midnight UTC when spent | Raise `GHOST_BUDGET`, then shard (section 3) |
| Live feeds (`/feeds/*`) | Separate feeds Durable Object (`worker/feeds.ts`), cached at each PoP | `FEED_BUDGET`: 200,000/day (rarely hit; edge caches serve most traffic) | Same |

Key design properties:

- **One origin.** Game, relay and feeds share `understockholm.com` (and the dev server in `scripts/dev.ts`), so clients need no relay URL (`VITE_GHOSTS_URL` still overrides it; `off` disables it).
- **Graceful degradation.** Only other players pause under budget pressure; the game and live feeds stay up.
- **Fixed upstream load.** Only the feeds object calls Trafiklab, SMHI, Open-Meteo and Sveriges Radio, once per interval for all visitors. Browsers never contact external APIs.

The Bun dev relay (`server/ghosts.ts`) and Cloudflare Durable Objects (`worker/hub.ts`, `worker/feeds.ts`, `worker/budget.ts`) share protocol, cache, GTFS and limit logic in `server/pose.ts`, `server/feedCore.ts`, `server/gtfsFeed.ts`, `server/perfCore.ts` and `server/errorCore.ts`. Only storage differs (local files vs Durable Object SQLite).

## 1. Deploying

Deploy only with `bun run deploy` (`scripts/deploy.ts`). It requires a clean, pushed tree, runs the full quality gate, builds with `SITE_URL` and uploads static assets plus the Worker via `bunx wrangler deploy`. Only relay paths (`run_worker_first` in `wrangler.jsonc`) invoke the Worker; static files cost nothing. Flags: `--dry-run` stops before upload; `--landing` deploys only the landing pages (`LANDING_ONLY=1`).

- **No recorded announcements.** Plain `bun run deploy` builds with `RECORDINGS=0` (browser speech, synthesized chime/buzzer; no Utrop clips uploaded). Only public-domain/CC0 files in `audio/sfx/` ship. Never pass `--with-recordings` without rights clearance.
- **Secrets.** Set once with `bunx wrangler secret put <name>`: `TRAFIKLAB_RT_KEY`, `TRAFIKLAB_STATIC_KEY`, `NOTES_ADMIN_TOKEN` and `ALERT_URL`. Never prefix with `VITE_`. In non-interactive shells, pipe via stdin (`printf %s "$VAL" | bunx wrangler secret put NAME`).
- **Alerts.** When `ALERT_URL` is set (for example an [ntfy.sh](https://ntfy.sh) topic URL kept secret):
  - The hub posts fatal client errors (excluding `ENVIRONMENT` failures like missing WebGL) once per error group per week and at most once per hour (`alertFor` in `server/errorCore.ts`).
  - The feeds object alerts when SL's feed fails for 15 minutes (`SL_ALERT_MS` in `server/feedCore.ts`) and when it recovers, plus on GTFS timetable download failures and low remaining service days (`GtfsOptions.alert` in `server/gtfsFeed.ts`).
- **Rollback.** Run `bunx wrangler rollback` yourself to restore the previous Worker and static assets immediately (`bunx wrangler deployments list` lists versions), then fix forward with `bun run deploy`.
- **No Git auto-deploy.** Do not enable Cloudflare Git/Pages auto-deploys on push; deploys must pass the full local release gate.
- **Local preview.** `bunx wrangler dev --port 8911` runs the Worker and both Durable Objects against `dist/` (reading Trafiklab keys from `.env.local`). `bun run serve:prod` serves `dist/` with the Bun relay for gate checks.

## 2. The hub and the feeds' object

`worker/index.ts` routes `/ghosts`, `/notes`, `/perf` and `/errors` to `worker/hub.ts`, and `/feeds/*` to `worker/feeds.ts`, both using SQLite storage in Western Europe (`locationHint`). Splitting them keeps daily GTFS downloads and realtime parses off player WebSocket ticks and gives each object its own 128 MB memory limit. The feeds object hibernates between requests.

- **Other players.** Plain WebSockets ticked with `setInterval` while clients are connected. Clients send poses every 0.5 s when another player is within 500 m and every 5 s otherwise (`SEND_EVERY`, `NEAR`, `KEEP_ALIVE_MS` in `src/game/ghosts.ts`), and receive snapshots twice a second (`TICK_MS` in `server/pose.ts`) of the 48 nearest players (`MAX_SENT`). Cap: `MAX_CLIENTS` (200); excess connections close with code `4001`.
- **Notes, `/perf` and `/errors`.** Stored in the hub's SQLite database. Reports carry the client Git build version; `/perf` separates recent build + battery-saver cohorts, and `/errors` groups asset failures across build hashes.
- **Feeds.** Shared cache (`server/feedCore.ts`) refreshes at most once per interval while requested: SL every 15 s, traffic deviations every 2 min, warnings every 5 min, weather every 15 min, news every 30 min. Stale-while-revalidate answers immediately while refreshing via `waitUntil`; failed upstreams back off (honouring `Retry-After`) and expired copies past max age are dropped. Edge PoPs cache fresh responses. Set Cloudflare **Browser Cache TTL** to **Respect Existing Headers** (including any cache rule on `/feeds/*`).

## 3. Rate limits

Ordered from cheapest to most expensive:

1. **Upstream polling.** Only the feeds object polls sources (4 SL realtime requests/min vs Trafiklab Silver's 250/min).
2. **Edge cache.** `/feeds/*` strips query strings from the cache key; unknown feed paths fail in the Worker without waking an object.
3. **Per-minute IP limit (`LIMIT` in `wrangler.jsonc`).** 120 requests/min per address (IPv4 as-is, IPv6 grouped by `/64` via `addressKey` in `server/limits.ts`) to routes reaching an object; excess gets `429` with `Retry-After`. POST bodies must declare `Content-Length` <= 16 KB (`MAX_BODY`).
4. **Per-address daily share (`ADDRESS_DAY` / `BLOCK_DAY` in `server/limits.ts`).** 30,000 billed requests/day per address (1 HTTP request or 20 WebSocket messages) and 200,000/day per IPv6 `/48`, tracked in memory per object (overflowing past 100,000 addresses into a shared bucket). Exceeded addresses receive code `4000` (sockets) or `429` with `x-spent-until` and `x-spent-scope`, which the Worker caches until midnight UTC to block further traffic at the edge.
5. **In-hub limits.** One note per address every 90 s (30/hour global); one `/perf` report per address per minute; one `/errors` report per address every 10 s; `/perf` and `/errors` HTML rebuild at most once per minute (`AGGREGATE_MS`); max 16 sockets per address (`MAX_PER_ADDRESS`); per-socket token bucket of 10 burst / 4 per second, max 256 bytes, closed with code `4002` if >20 messages overrun in 0.5 s. Delete spam with `DELETE /notes?since=<epoch ms>` (`NOTES_ADMIN_TOKEN`).
6. **Daily object budgets.** Three independent ceilings counted in billed requests (HTTP requests + incoming WebSocket messages / 20):
   - `GHOST_BUDGET` (1,000,000/day; defaults to 90,000 if unset): closes and refuses sockets with code `4000` until midnight UTC.
   - `DATA_BUDGET` (100,000/day): notes and reports return `503` until midnight UTC.
   - `FEED_BUDGET` (200,000/day): feeds return `503` until midnight UTC; game falls back to timetable.
   - `/perf` reports daily spend across all three plus GTFS status; objects log warnings at 80% and 100%.

`scripts/worker-check.ts` (part of `bun run check --quick`) verifies limits 4 and 6 end to end in `wrangler dev`.

At 1,000,000 `GHOST_BUDGET` (~2,700 player-hours/day), overage past included requests is at most ~$0.15/day (~$0.05/day for feeds/data). Keep a finite budget number (never `off`) and configure a Cloudflare billing alert plus a WAF rate-limit rule on `/feeds/*`.

### Sharding past 200 concurrent players

When concurrency outgrows one hub object:

- Route `/ghosts?zone=<n>` to `ghosts-<n>` by station stretch (`x` range), keeping notes, reports and feeds on their single objects.
- Overlap zone boundaries by a station and open the next socket before closing the old one on crossing.
- Overflow full zones (`>200`) to `ghosts-<n>-2`, reporting per-shard counts to the hub for the global player count.

## 4. SL data from GTFS Regional

Both relays build `feeds/sl` from Trafiklab's GTFS Regional static and realtime feeds (`server/gtfs.ts`, `server/gtfsFeed.ts`). If keys are missing, or realtime fails longer than `SL_KEEP` (5 min), `feeds/sl` becomes unavailable and every line falls back to the timetable together.

- **Static timetable (`sl.zip`).** Downloaded once daily in production (weekly in dev) from `https://opendata.samtrafiken.se/gtfs/sl/sl.zip?key=...` (~48 MB). `unzip` in `server/gtfs.ts` streams the archive and retains only the seven needed files (~14 MB, skipping the 34 MB `shapes.txt`) to stay inside the Durable Object's 128 MB RAM cap. Parsed trips (three weeks of service days, ~4.5 MB JSON) persist in `GTFS_FILE` (`server/gtfs-timetable.json`) or Durable Object SQLite (500 kB chunks), so temporary download failures do not disrupt service. Failed downloads back off: 30 min, 1 h, 2 h, 4 h, then every 6 h.
- **Realtime (`TripUpdates.pb`).** Polled every 15 s while active from `https://opendata.samtrafiken.se/gtfs-rt/sl/TripUpdates.pb?key=...` (~300 kB gzip) and merged over the static timetable by `trip_id`. Platforms map to stations by `stop_name` and to SL site IDs from the network table; 17-digit `trip_id` values map to short stable numeric journey IDs for the client.
- **Compression header.** Both endpoints return `406` without `Accept-Encoding: gzip`, which `source` in `server/feedCore.ts` sends explicitly for Cloudflare's runtime.

Trafiklab free quotas (project `under-stockholm`):

| Level | Realtime | Static |
| --- | --- | --- |
| Bronze (default) | 50/min, 30,000/month (90 s interval) | 10/min, 50/month |
| Silver (active) | 250/min, 2,000,000/month (15 s interval) | 10/min, 250/month |

## Cost

Cloudflare pricing (checked September 2026, [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)):

| Durable Objects | Free | Paid ($5/month base) |
| --- | --- | --- |
| Requests | 100,000/day | 1M/month included, then $0.15/M |
| Duration | 13,000 GB-s/day | 400,000 GB-s/month included, then $12.50/M GB-s |
| Incoming WebSocket messages | billed 20:1 | billed 20:1 |
| Outgoing WebSocket messages | free | free |

At 2 poses/s, one player-hour costs ~360 billed requests (7,200 messages at 20:1). Static files are free in every tier.

| Scenario | Free plan | Workers Paid |
| --- | --- | --- |
| Few hundred player-hours/day | Everything works | $5/month |
| 10,000 players/day, 15 min each (2,500 player-hours) | Game + live feeds work; ghosts pause midday | ~$5/month + a few dollars |
| 5,000 concurrent | Same | ~25 shards: ~$0.40/hour at peak (without shards, first 200 see each other) |
| 50,000 concurrent | Same | ~250 shards: ~$4/hour at peak |

## Alternatives

The Bun relay (`server/ghosts.ts`) runs standalone behind any reverse proxy forwarding `/ghosts`, `/feeds`, `/notes`, `/perf` and `/errors`, or on a separate host via `VITE_GHOSTS_URL=wss://<relay-host>/ghosts` (which automatically adds that origin to the build CSP). Shared security headers live in `server/headers.ts`.

- **Oracle Cloud Always Free (ARM VM):** free compute, self-managed VM/TLS, egress costs at scale.
- **Small VPS (5 to 20 EUR/month):** predictable bill, self-managed upkeep.
- **Home host + Cloudflare Tunnel:** free, tied to home uptime.
