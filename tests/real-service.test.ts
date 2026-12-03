import { expect, test } from 'bun:test';
import { STATION_SPACING, TRAIN_HALF_L, TRAIN_NOSE } from '../src/game/layout';
import { NETWORK, networkServices } from '../src/game/line';
import { RealSchedule, SIGNAL_HOLD } from '../src/game/realService';
import type { Sighting } from '../src/game/sl';
import { Timetable } from '../src/game/timetable';

const stationX = [0, 1, 2, 3].map((i) => i * STATION_SPACING);
const timetable = new Timetable(stationX);
const T0 = 1_800_000_000;
const GAP = 110;

const sighting = (journey: number, direction: 1 | 2, station: number, time: number): Sighting => ({
  journey, line: '10', direction, destination: direction === 1 ? 'Hjulsta' : 'Kungsträdgården', station, time, atStop: false,
});

/** A westbound journey leaving Kungsträdgården at T0 and every station GAP seconds later. */
const westbound = (id = 1, start = T0) => [0, 1, 2, 3].map((s) => sighting(id, 1, s, start + s * GAP));

function trace(schedule: RealSchedule, from: number, to: number, step = 0.5) {
  const out: { t: number; clock: number; rate: number; x: number; doors: number; phase: string }[] = [];
  for (let t = from; t <= to; t += step) {
    schedule.update(t);
    const c = schedule.slot(0, t);
    if (!c) { out.push({ t, clock: NaN, rate: 0, x: NaN, doors: 0, phase: 'none' }); continue; }
    const st = timetable.stateAt(c.clock);
    out.push({ t, clock: c.clock, rate: c.rate, x: st.x, doors: st.doors, phase: st.phase });
  }
  return out;
}

test('a westbound train stands at each platform with open doors until SL says it leaves', () => {
  const schedule = new RealSchedule(timetable, 6);
  schedule.store.update(westbound(), T0 - 600);
  const run = trace(schedule, T0 - 200, T0 + 3 * GAP + 120);
  for (let s = 0; s < 4; s++) {
    const due = T0 + s * GAP;
    const before = run.find((p) => p.t >= due - 6)!;
    expect(before.phase).toBe('dwell');
    expect(before.doors).toBe(1);
    expect(Math.abs(before.x - stationX[s])).toBeLessThan(1);
    // Gone within a few seconds of the expected departure.
    const after = run.find((p) => p.t >= due + 8)!;
    expect(after.phase).toBe('moving');
  }
});

test('the train clock never runs backwards and the run ends in the west cavern', () => {
  const schedule = new RealSchedule(timetable, 6);
  schedule.store.update(westbound(), T0 - 600);
  const run = trace(schedule, T0 - 200, T0 + 3 * GAP + 200);
  const live = run.filter((p) => p.phase !== 'none');
  for (let i = 1; i < live.length; i++) expect(live[i].clock).toBeGreaterThanOrEqual(live[i - 1].clock);
  // Tunnel runs are slower than the game's own, never faster than a quarter over.
  expect(Math.max(...live.map((p) => p.rate))).toBeLessThanOrEqual(1 / 0.75 + 1e-9);
  expect(run[run.length - 1].phase).toBe('none');
});

test('a later expected departure keeps the train at the platform instead of making it jump', () => {
  const schedule = new RealSchedule(timetable, 6);
  schedule.store.update(westbound(), T0 - 600);
  const run = trace(schedule, T0 - 200, T0 + GAP - 20);
  // SL now says the train leaves T-Centralen 40 s late.
  schedule.store.update([sighting(1, 1, 1, T0 + GAP + 40), sighting(1, 1, 2, T0 + 2 * GAP + 40), sighting(1, 1, 3, T0 + 3 * GAP + 40)], T0 + GAP - 20);
  const rest = trace(schedule, T0 + GAP - 19.5, T0 + GAP + 60);
  const all = [...run, ...rest].filter((p) => p.phase !== 'none');
  for (let i = 1; i < all.length; i++) expect(Math.abs(all[i].x - all[i - 1].x)).toBeLessThan(15);
  expect(rest.find((p) => p.t >= T0 + GAP + 30)!.phase).toBe('dwell');
  expect(rest.find((p) => p.t >= T0 + GAP + 50)!.phase).toBe('moving');
});

test('an eastbound train comes out of the west cavern and ends at Kungsträdgården', () => {
  const schedule = new RealSchedule(timetable, 6);
  // SL lists no departures from Kungsträdgården toward itself; that stop is estimated.
  schedule.store.update([3, 2, 1].map((s) => sighting(2, 2, s, T0 + (3 - s) * GAP)), T0 - 600);
  const run = trace(schedule, T0 - 120, T0 + 4 * GAP + 120);
  const first = run.find((p) => p.phase !== 'none')!;
  expect(first.x).toBeGreaterThan(stationX[3]);
  const atEnd = run.filter((p) => p.phase === 'dwell' && Math.abs(p.x - stationX[0]) < 1);
  expect(atEnd.length).toBeGreaterThan(0);
  expect(run[run.length - 1].phase).toBe('none');
});

test('a journey first seen halfway is placed where it would be by now', () => {
  const schedule = new RealSchedule(timetable, 6);
  // Only Rådhuset and Fridhemsplan are still listed: the train is between T-Centralen and Rådhuset.
  schedule.store.update(westbound().slice(2), T0 + GAP + 30);
  schedule.update(T0 + GAP + 30);
  const c = schedule.slot(0, T0 + GAP + 30)!;
  const st = timetable.stateAt(c.clock);
  expect(st.phase).toBe('moving');
  expect(st.x).toBeGreaterThan(stationX[1]);
  expect(st.x).toBeLessThan(stationX[2]);
});

test('boards show the next real departure per track', () => {
  const schedule = new RealSchedule(timetable, 6);
  schedule.store.update([...westbound(1), ...westbound(3, T0 + 300)], T0 - 600);
  schedule.update(T0 - 100);
  const next = schedule.nextDeparture(1, 1, T0 - 100)!;
  expect(next.journey.id).toBe(1);
  expect(next.departs).toBe(GAP + 100);
  expect(schedule.nextDeparture(1, 2, T0 - 100)).toBeNull();
});

test('a journey with no time on the route yet never hides the next train on the board', () => {
  const schedule = new RealSchedule(timetable, 6);
  // Journey 2 is only known beyond the game's stretch (station 9), as a real trip that starts outside it.
  schedule.store.update([...westbound(1, T0 + 60), sighting(2, 1, 9, T0 + 30)], T0 - 600);
  const next = schedule.nextDeparture(1, 1, T0);
  expect(next?.journey.id).toBe(1);
  expect(next?.departs).toBe(60 + GAP);
});

const TRAIN_LEN = 2 * (TRAIN_HALF_L + TRAIN_NOSE);

/** Steps a multi-route schedule and checks every same-track pair stays clear and every clock stays monotonic. */
function checkSafety(schedule: RealSchedule, timetables: readonly Timetable[], slots: number, from: number, to: number, step = 0.5) {
  let minDist = Infinity;
  const prevClock = new Map<number, number>();
  for (let t = from; t <= to; t += step) {
    schedule.update(t);
    const active: Array<{ id: number; x: number; y: number; z: number; phase: string }> = [];
    for (let s = 0; s < slots; s++) {
      const c = schedule.slot(s, t);
      if (!c) continue;
      const prev = prevClock.get(c.journey.id);
      if (prev !== undefined) expect(c.clock).toBeGreaterThanOrEqual(prev - 1e-9);
      prevClock.set(c.journey.id, c.clock);
      const st = timetables[c.route].stateAt(c.clock);
      active.push({ id: c.journey.id, x: st.x, y: st.y, z: st.z, phase: st.phase });
    }
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (Math.abs(a.z - b.z) < 2 && Math.abs(a.y - b.y) < 2) {
          minDist = Math.min(minDist, Math.abs(a.x - b.x));
        }
      }
    }
  }
  return minDist;
}

test('a following train stops at a red signal behind a delayed train and never overlaps it', () => {
  const schedule = new RealSchedule(timetable, 6);
  // Two westbound trains 90 s apart; the leader is then delayed by 3 minutes at station 1.
  schedule.store.update([...westbound(1, T0), ...westbound(2, T0 + 90)], T0 - 600);
  const minBefore = checkSafety(schedule, [timetable], 6, T0 - 200, T0 + GAP - 10);
  schedule.store.update([
    sighting(1, 1, 1, T0 + GAP + 180),
    sighting(1, 1, 2, T0 + 2 * GAP + 180),
    sighting(1, 1, 3, T0 + 3 * GAP + 180),
  ], T0 + GAP - 10);
  const minAfter = checkSafety(schedule, [timetable], 6, T0 + GAP - 9.5, T0 + 3 * GAP + 360);
  expect(Math.min(minBefore, minAfter)).toBeGreaterThanOrEqual(SIGNAL_HOLD - 1);
  expect(Math.min(minBefore, minAfter)).toBeGreaterThan(TRAIN_LEN);
  // Both trains eventually clear the line without deadlocking.
  expect(schedule.slot(0, T0 + 3 * GAP + 360)).toBeNull();
  expect(schedule.slot(1, T0 + 3 * GAP + 360)).toBeNull();
});

test('a train blocked right outside a platform keeps its doors open without jumping backwards', () => {
  const schedule = new RealSchedule(timetable, 6);
  // Two trains only 25 s apart: the follower wants to leave station 0 while the leader is still clearing the block.
  schedule.store.update([...westbound(1, T0), ...westbound(2, T0 + 25)], T0 - 600);
  const minDist = checkSafety(schedule, [timetable], 6, T0 - 200, T0 + 3 * GAP + 240);
  expect(minDist).toBeGreaterThanOrEqual(SIGNAL_HOLD - 1);
});

test('cold-start mid-journey replay separates bunched trains on the very first frame', () => {
  const schedule = new RealSchedule(timetable, 6);
  // First seen right when both trains would otherwise occupy station 1 together.
  schedule.store.update([...westbound(1, T0), ...westbound(2, T0 + 10)], T0 + GAP - 5);
  const minDist = checkSafety(schedule, [timetable], 6, T0 + GAP - 5, T0 + 3 * GAP + 180);
  expect(minDist).toBeGreaterThanOrEqual(SIGNAL_HOLD - 1);
});

test('commuter trains with 6 to 10 minute real hops and converging branches never collide at stations', () => {
  const services = networkServices(NETWORK);
  const commLi = NETWORK.lines.findIndex((l) => l.id === 'commuter');
  const line = NETWORK.lines[commLi];
  const ls = services[commLi];
  const routes = line.routes.map((r) => r.number);
  const byName = (name: string) => NETWORK.stations.findIndex((s) => s.lines.includes(commLi) && s.name === name);
  const schedule = new RealSchedule(ls.timetables, 20, routes);

  const mk = (journey: number, lineNum: string, direction: 1 | 2, dest: string, stops: Array<[string, number]>): Sighting[] =>
    stops.map(([name, offset]) => ({ journey, line: lineNum, direction, destination: dest, station: byName(name), time: T0 + offset, atStop: false }));

  // Reproduces the real SL pattern that used to collide:
  // 1) Northbound 40 (Stuvsta -> Älvsjö) and 43 (Farsta strand -> Älvsjö, 360 s hop) 180 s apart at Älvsjö.
  // 2) Southbound 41 (Rosersberg -> Upplands Väsby) and 40 (Arlanda C -> Upplands Väsby, 600 s hop) converging at Upplands Väsby.
  // 3) Southbound 41 (Solna -> Odenplan -> City) and 43 (Sundbyberg -> Odenplan -> City) 120 s apart at Odenplan.
  const sightings: Sighting[] = [
    ...mk(101, '40', 2, 'Uppsala C', [['Stuvsta', 0], ['Älvsjö', 240], ['Årstaberg', 420], ['Stockholms södra', 600], ['Stockholm City', 900], ['Stockholm Odenplan', 1020]]),
    ...mk(102, '43', 2, 'Kungsängen', [['Farsta strand', 60], ['Älvsjö', 420], ['Årstaberg', 600], ['Stockholms södra', 780], ['Stockholm City', 1080], ['Stockholm Odenplan', 1200]]),
    ...mk(201, '41', 1, 'Södertälje centrum', [['Rosersberg', 0], ['Upplands Väsby', 300], ['Rotebro', 540], ['Solna', 1560], ['Stockholm Odenplan', 1800], ['Stockholm City', 2100]]),
    ...mk(202, '40', 1, 'Södertälje centrum', [['Arlanda C', 0], ['Upplands Väsby', 600], ['Rotebro', 840], ['Solna', 1860], ['Stockholm Odenplan', 2100], ['Stockholm City', 2400]]),
    ...mk(301, '43', 1, 'Västerhaninge', [['Sundbyberg', 1620], ['Stockholm Odenplan', 1920], ['Stockholm City', 2220], ['Stockholms södra', 2400], ['Årstaberg', 2580], ['Älvsjö', 2760]]),
  ];
  schedule.store.update(sightings, T0 - 300);
  // Gap estimator preserves real 600 s commuter hops instead of capping them at 300 s.
  expect(schedule.store.gap(byName('Arlanda C'), byName('Upplands Väsby'))).toBe(600);

  const minDist = checkSafety(schedule, ls.timetables, 20, T0 - 120, T0 + 2900, 0.5);
  expect(minDist).toBeGreaterThanOrEqual(SIGNAL_HOLD - 1);
  expect(minDist).toBeGreaterThan(TRAIN_LEN);
});

test('a train approaching a stacked lower-level platform stops clear of a delayed train standing there', () => {
  const services = networkServices(NETWORK);
  const redLi = NETWORK.lines.findIndex((l) => l.id === 'red');
  const line = NETWORK.lines[redLi];
  const ls = services[redLi];
  const routes = line.routes.map((r) => r.number);
  const byName = (name: string) => NETWORK.stations.findIndex((s) => s.lines.includes(redLi) && s.name === name);
  const schedule = new RealSchedule(ls.timetables, 10, routes);

  // Track 1 (outbound toward Norsborg/Fruängen) drops to the lower level at T-Centralen across STACK.portal.
  const stops = ['Östermalmstorg', 'T-Centralen', 'Gamla stan', 'Slussen'];
  const trip = (id: number, lineNum: string, start: number, tcDelay = 0): Sighting[] =>
    stops.map((name, i) => ({
      journey: id, line: lineNum, direction: 1, destination: lineNum === '13' ? 'Norsborg' : 'Fruängen',
      station: byName(name), time: T0 + start + i * 110 + (i >= 1 ? tcDelay : 0), atStop: false,
    }));

  schedule.store.update([...trip(1, '13', 0, 180), ...trip(2, '14', 60, 0)], T0 - 300);
  const minDist = checkSafety(schedule, ls.timetables, 10, T0 - 120, T0 + 700, 0.5);
  expect(minDist).toBeGreaterThanOrEqual(SIGNAL_HOLD - 1);
  expect(minDist).toBeGreaterThan(TRAIN_LEN);
});
