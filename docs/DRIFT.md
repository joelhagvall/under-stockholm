# Hosting

Under Stockholm runs on Cloudflare Workers Paid ($5/month plus usage) with finite daily request caps (`wrangler.jsonc`) so traffic spikes cannot create runaway bills.

## What runs where

| Part | Where | Scaling path |
| --- | --- | --- |
| Game (`dist/`) | Worker static assets (free, unlimited) | Same |
| Other players, notes, clock, `/perf`, `/errors` | Worker + hub Durable Object (`worker/hub.ts`, SQLite, Western Europe) | Raise `GHOST_BUDGET`, then shard (section 3) |
| Live feeds (`/feeds/*`) | Separate feeds Durable Object (`worker/feeds.ts`, hibernating, cached at each PoP) | Same |

- **One origin.** Game, relay and feeds share `understockholm.com` (`VITE_GHOSTS_URL` overrides the relay; `off` disables it).
- **Graceful degradation.** Under budget pressure only other players pause; the game and live feeds stay up.
- **Fixed upstream load.** Only the feeds object calls Trafiklab, SMHI, Open-Meteo and Sveriges Radio; browsers never contact external APIs.
- **Shared core.** The Bun dev relay (`server/ghosts.ts`) and Durable Objects (`worker/`) share protocol, cache, GTFS and limit logic in `server/`; only storage differs.

## 1. Deploying

Deploy only with `bun run deploy` (`scripts/deploy.ts`): clean pushed tree, full release gate, `RECORDINGS=0` default, and upload via Wrangler. Flags: `--dry-run`, `--landing`.

- **No recorded announcements.** Never pass `--with-recordings` without rights clearance; only public-domain/CC0 files in `public/audio/sfx/` ship.
- **Secrets.** Set once via `bunx wrangler secret put <name>` (pipe stdin in non-interactive shells): `TRAFIKLAB_RT_KEY`, `TRAFIKLAB_STATIC_KEY`, `NOTES_ADMIN_TOKEN`, `ALERT_URL`.
- **Alerts.** When `ALERT_URL` is set (for example a secret ntfy.sh topic URL), the hub alerts on fatal client errors and the feeds object alerts on sustained SL/GTFS outages and low service days.
- **Rollback.** Run `bunx wrangler rollback` (`bunx wrangler deployments list` lists versions), then fix forward with `bun run deploy`.
- **No Git auto-deploy.** Do not enable Cloudflare Git/Pages auto-deploys on push; deploys must pass the local release gate.
- **Local preview.** `bunx wrangler dev --port 8911` runs the Worker and Durable Objects against `dist/`; `bun run serve:prod` serves `dist/` with the Bun relay.

## 2. The hub and the feeds' object

Splitting `worker/hub.ts` and `worker/feeds.ts` keeps daily GTFS downloads off player WebSocket ticks and gives each Durable Object its own 128 MB memory cap.

- **Feeds caching.** `server/feedCore.ts` serves stale-while-revalidate via `waitUntil`, backs off on failures (`Retry-After`), and drops copies past max age. Set Cloudflare **Browser Cache TTL** to **Respect Existing Headers** (including any cache rule on `/feeds/*`).
- **Moderation.** Delete note spam with `DELETE /notes?since=<epoch ms>` using `NOTES_ADMIN_TOKEN`.

## 3. Rate limits

Layered from cheapest to most expensive (exact constants live in `wrangler.jsonc`, `server/limits.ts` and `server/pose.ts`; verified end to end by `scripts/worker-check.ts`):

1. **Upstream polling.** Single-origin polling from the feeds object (4 SL realtime requests/min vs Trafiklab Silver's 250/min).
2. **Edge cache.** `/feeds/*` strips query strings from the cache key; unknown feed paths fail in the Worker without waking an object.
3. **Per-minute IP limit (`LIMIT`).** Per IPv4 or IPv6 `/64` on object-bound routes, plus `POST` body size cap.
4. **Per-address daily share.** Daily billed-request caps per address and per IPv6 `/48`; exceeded addresses return edge-cacheable block headers until midnight UTC.
5. **In-hub limits.** Per-address cooldowns on notes, `/perf` and `/errors`, per-address socket cap and per-socket token bucket.
6. **Daily object budgets.** Independent `GHOST_BUDGET`, `DATA_BUDGET` and `FEED_BUDGET` ceilings (HTTP requests + incoming WebSocket messages / 20), resetting at midnight UTC.

Keep budgets finite (never `off`) and keep a Cloudflare billing alert plus a WAF rate-limit rule on `/feeds/*`.

### Sharding past 200 concurrent players

When concurrency outgrows one hub object:

- Route `/ghosts?zone=<n>` to `ghosts-<n>` by station stretch (`x` range), keeping notes, reports and feeds on single objects.
- Overlap zone boundaries by a station and open the next socket before closing the old one on crossing.
- Overflow full zones (`>200`) to `ghosts-<n>-2`, reporting per-shard counts to the hub for the global count.

## 4. SL data from GTFS Regional

Both relays build `feeds/sl` from Trafiklab GTFS Regional static (`sl.zip`, streamed in `server/gtfs.ts` to skip `shapes.txt` inside the 128 MB cap) and realtime (`TripUpdates.pb`), falling back to the timetable if keys are missing or realtime stays down past max age.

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

The Bun relay (`server/ghosts.ts`) runs standalone behind any reverse proxy forwarding `/ghosts`, `/feeds`, `/notes`, `/perf` and `/errors`, or on a separate host via `VITE_GHOSTS_URL=wss://<relay-host>/ghosts` (auto-added to CSP).

- **Oracle Cloud Always Free (ARM VM):** free compute, self-managed VM/TLS, egress costs at scale.
- **Small VPS (5 to 20 EUR/month):** predictable bill, self-managed upkeep.
- **Home host + Cloudflare Tunnel:** free, tied to home uptime.
