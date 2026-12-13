// Extracts the complete station and line catalog directly from `NETWORK` and the art walk plaques, printed as JSON
// when run as a script (`scripts/seo.ts` runs it under Bun so `vite.config.ts` never bundles three.js or non-native
// extensionless game imports).

import enArt from '../src/game/i18n/en.json';
import svArt from '../src/game/i18n/sv.json';
import { isOutdoor, NETWORK, stationRise, type LineDef, type StationDef } from '../src/game/line';

export interface StationSummary {
  name: string;
  slug: string;
  lineId: LineDef['id'];
  lineNameSv: string;
  lineNameEn: string;
  routes: string[];
  sharedWith: LineDef['id'][];
  open: boolean;
  city: boolean;
  architecture: StationDef['architecture'];
  rise: number | null;
  riders: number;
  exits: string;
  halls: number;
  incline: boolean;
  service: StationDef['service'] | null;
  passage: string | null;
  artSv: [string, string] | null;
  artEn: [string, string] | null;
}

export interface LineSummary {
  id: LineDef['id'];
  nameSv: string;
  nameEn: string;
  color: string;
  routes: { number: string; inbound: string; outbound: string }[];
  stations: StationSummary[];
}

export interface NetworkCatalog {
  lines: LineSummary[];
  uniqueStations: StationSummary[];
  /** Stations of the metro, and of the commuter trains (a station on both, as Farsta strand, counts in each). */
  metroCount: number;
  railCount: number;
  tramCount: number;
  /** Lines as the player sees them (the commuter trains are one, however the model splits them), and their routes. */
  shownLines: number;
  routeCount: number;
  openCount: number;
  undergroundCount: number;
  inclineCount: number;
  artWalkCount: number;
  deepest: StationSummary[];
}

const LINE_EN: Record<LineDef['id'], string> = {
  blue: 'Blue line',
  red: 'Red line',
  green: 'Green line',
  commuter: 'Commuter trains',
  gnesta: 'Commuter trains',
  tram: 'Tvärbanan light rail',
};

/** URL-safe deterministic anchor slug for a Swedish station name. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replaceAll('å', 'a')
    .replaceAll('ä', 'a')
    .replaceAll('ö', 'o')
    .replaceAll('é', 'e')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function artFor(source: Record<string, string[]>, name: string): [string, string] | null {
  const pair = source[name];
  return pair && pair.length >= 2 ? [pair[0], pair[1]] : null;
}

export function extractCatalog(): NetworkCatalog {
  const svPlaques = svArt.art.stations as Record<string, string[]>;
  const enPlaques = enArt.art.stations as Record<string, string[]>;

  // Merge internal lines with the same player-visible name (commuter + route 48) into one line.
  const canonicalId = new Map<LineDef['id'], LineDef['id']>();
  for (const line of NETWORK.lines) {
    const first = NETWORK.lines.find((l) => l.name === line.name)!;
    canonicalId.set(line.id, first.id);
  }

  const linesByName = new Map<string, LineDef['id'][]>();
  for (const line of NETWORK.lines) {
    const cid = canonicalId.get(line.id)!;
    for (const st of line.stations) {
      const list = linesByName.get(st.name) ?? [];
      if (!list.includes(cid)) list.push(cid);
      linesByName.set(st.name, list);
    }
  }

  const indexByKey = new Map<string, number>();
  NETWORK.stations.forEach((st, i) => {
    indexByKey.set(`${NETWORK.lines[st.line].id}:${st.name}`, i);
  });

  const mergedLines = new Map<LineDef['id'], LineSummary>();
  for (const line of NETWORK.lines) {
    const cid = canonicalId.get(line.id)!;
    const isAttached = cid !== line.id;
    let summary = mergedLines.get(cid);
    if (!summary) {
      summary = {
        id: cid,
        nameSv: line.name,
        nameEn: LINE_EN[cid],
        color: line.color,
        routes: [],
        stations: [],
      };
      mergedLines.set(cid, summary);
    }
    for (const r of line.routes) {
      summary.routes.push({ number: r.number, inbound: r.inbound, outbound: r.outbound });
    }
    // Attached branches (route 48) list outward from their junction so they read consistently with other branches.
    const rawList = isAttached ? [...line.stations].reverse() : line.stations;
    for (const raw of rawList) {
      const ownerLine = 'shared' in raw && raw.shared ? raw.shared : line.id;
      const idx = indexByKey.get(`${ownerLine}:${raw.name}`)!;
      const st = NETWORK.stations[idx];
      const open = isOutdoor(NETWORK, idx);
      const routes = raw.branch
        ? (Array.isArray(raw.branch) ? [...raw.branch] : [raw.branch])
        : line.routes.map((r) => r.number);
      const existing = summary.stations.find((s) => s.name === raw.name);
      if (existing) {
        for (const r of routes) if (!existing.routes.includes(r)) existing.routes.push(r);
        existing.routes.sort((a, b) => Number(a) - Number(b));
        continue;
      }
      const sharedWith = (linesByName.get(raw.name) ?? []).filter((id) => id !== cid);
      summary.stations.push({
        name: raw.name,
        slug: slugify(raw.name),
        lineId: cid,
        lineNameSv: summary.nameSv,
        lineNameEn: summary.nameEn,
        routes: [...routes].sort((a, b) => Number(a) - Number(b)),
        sharedWith,
        open,
        city: !!st.city,
        architecture: st.architecture,
        rise: open ? null : stationRise(NETWORK, idx),
        riders: st.riders,
        exits: st.exits,
        halls: st.halls?.length ?? 1,
        incline: !!st.halls?.some((h) => h.incline),
        service: st.service ?? null,
        passage: st.passage ?? null,
        artSv: artFor(svPlaques, raw.name),
        artEn: artFor(enPlaques, raw.name),
      });
    }
  }
  const lines: LineSummary[] = [...mergedLines.values()].map((l) => ({
    ...l,
    routes: [...l.routes].sort((a, b) => Number(a.number) - Number(b.number)),
  }));

  const uniqueMap = new Map<string, StationSummary>();
  for (const line of lines) {
    for (const s of line.stations) {
      const existing = uniqueMap.get(s.name);
      if (!existing) {
        uniqueMap.set(s.name, { ...s, routes: [...s.routes] });
      } else {
        for (const r of s.routes) if (!existing.routes.includes(r)) existing.routes.push(r);
        if (s.rise !== null && (existing.rise === null || s.rise > existing.rise)) existing.rise = s.rise;
        if (s.incline) existing.incline = true;
      }
    }
  }
  const uniqueStations = [...uniqueMap.values()];
  const openCount = uniqueStations.filter((s) => s.open).length;
  const undergroundCount = uniqueStations.filter((s) => !s.open).length;
  const inclineCount = uniqueStations.filter((s) => s.incline).length;
  const artWalkCount = uniqueStations.filter((s) => s.artSv !== null).length;
  const deepest = [...uniqueStations]
    .filter((s) => s.rise !== null)
    .sort((a, b) => (b.rise ?? 0) - (a.rise ?? 0))
    .slice(0, 5);

  const railLines = new Set(NETWORK.lines.filter((l) => l.mode === 'rail').map((l) => l.id));
  const tramLines = new Set(NETWORK.lines.filter((l) => l.mode === 'tram').map((l) => l.id));
  const namesOf = (pred: (id: LineDef['id']) => boolean) => new Set(lines.filter((l) => pred(l.id)).flatMap((l) => l.stations.map((s) => s.name))).size;
  const metroCount = namesOf((id) => !railLines.has(id) && !tramLines.has(id));
  const railCount = namesOf((id) => railLines.has(id));
  const tramCount = namesOf((id) => tramLines.has(id));
  const shownLines = new Set(NETWORK.lines.map((l) => l.name)).size;
  const routeCount = NETWORK.lines.reduce((n, l) => n + l.routes.length, 0);
  return { lines, uniqueStations, metroCount, railCount, tramCount, shownLines, routeCount, openCount, undergroundCount, inclineCount, artWalkCount, deepest };
}

if (import.meta.main) {
  process.stdout.write(JSON.stringify(extractCatalog()));
}
