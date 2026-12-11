import { formatClock } from './clock';
import { forStation, type Disruption } from './disruptions';
import type { Journey } from './sl';
import type { Timetable, TrainState } from './timetable';

export interface ActiveServiceRef {
  active: boolean;
  state: TrainState | null;
  journey: Journey | null;
  timetable: Timetable;
  clock: number;
  rate: number;
}

/** A countdown as the boards show it: "Nu" once the train is in, minutes, or the clock time for one far off. */
export function boardEta(seconds: number, time: number, now = 20): string {
  return seconds < now ? 'Nu' : seconds > 45 * 60 ? formatClock(time + seconds) : `${Math.ceil(seconds / 60)} min`;
}

/**
 * Seconds until a real journey's train is in at a station, as its board counts: SL's departure, or 0 once the train
 * stands at the platform, or the shorter of SL's estimate and the live approach ETA.
 */
export function realArrival(
  services: readonly ActiveServiceRef[],
  journey: Journey,
  departs: number,
  station: number,
  track: 1 | 2,
): number {
  const svc = services.find((v) => v.active && v.state && v.journey?.id === journey.id);
  if (!svc?.state) return departs;
  const k = svc.timetable.stopIndex(station, track);
  const st = svc.state;
  if (k < 0) return departs;
  if (st.phase !== 'moving' && st.stop === k) return 0;
  if (st.phase === 'moving' && st.next === k) {
    return Math.min(departs, svc.timetable.secondsUntil(svc.clock, k) / Math.max(0.1, svc.rate));
  }
  return departs;
}

/** Rotates platform header notices (last train, SL station disruptions, SMHI warnings) every 6 seconds, or shows the active life-mode year. */
export function stationBanner(
  time: number,
  lifeYear: number | null,
  stationName: string,
  lineNumbers: readonly string[],
  disruptions: readonly Disruption[],
  warnings: readonly { header: string }[],
  lastTrain?: string,
): string | undefined {
  if (lifeYear !== null) return String(lifeYear);
  const texts = [
    ...(lastTrain ? [lastTrain] : []),
    ...forStation(disruptions, stationName, lineNumbers).map((d) => d.header),
    ...warnings.map((d) => d.header),
  ];
  return texts.length ? texts[Math.floor(time / 6) % texts.length] : undefined;
}

/** Caches the last train before the weekday night break per station and track for up to 60 seconds. */
export class LastTrainCache {
  private readonly cache = new Map<string, { at: number; value: number | null }>();

  get(
    time: number,
    station: number,
    track: 1 | 2,
    lookup: (time: number, station: number, track: 1 | 2, horizon: number) => number | null,
  ): number | null {
    const key = `${station}:${track}`;
    let entry = this.cache.get(key);
    if (!entry || Math.abs(time - entry.at) > 60 || (entry.value !== null && time > entry.value)) {
      const eta = lookup(time, station, track, 5 * 3600);
      entry = { at: time, value: eta === null ? null : time + eta };
      this.cache.set(key, entry);
    }
    return entry.value;
  }

  clear(): void {
    this.cache.clear();
  }
}
