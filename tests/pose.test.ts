import { expect, test } from 'bun:test';
import { flooding, hear, MAX_CLIENTS, MAX_PER_ADDRESS, MAX_SENT, MESSAGE_BUDGET, newPlayer, parsePose, readMessage, refill, refused, RIDE_TRIP, snapshots, spendMessage, STALE_MS, WATCH, type Player } from '../server/pose';

const player = (id: number, x: number | null, seen = 0, address = `10.0.0.${id}`): Player => ({ ...newPlayer(id, address, seen), pose: x === null ? null : [x, 0, 1, 0, -1, 0, 0] });

test('each player hears of the others nearest along the line, however many there are', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const players = Array.from({ length: 200 }, (_, i) => player(i + 1, Math.round(random() * 5000)));
  const out = snapshots(players, 1000);
  for (const me of players) {
    const sent = JSON.parse(out.get(me.id)!) as { n: number; p: number[][] };
    expect(sent.n).toBe(200);
    expect(sent.p.length).toBe(MAX_SENT);
    expect(sent.p.some((r) => r[0] === me.id)).toBe(false);
    // The same distances as sorting everyone for this player (ties may come in either order).
    const x = me.pose![0];
    const nearest = players.filter((o) => o !== me).map((o) => Math.abs(o.pose![0] - x)).sort((a, b) => a - b).slice(0, MAX_SENT);
    expect(sent.p.map((r) => Math.abs(r[1] - x)).sort((a, b) => a - b)).toEqual(nearest);
  }
});

test('players without a place yet, or gone quiet, are not sent, but still hear the others', () => {
  const out = snapshots([player(1, 10, 1000), player(2, null, 1000), player(3, 20, 1000 - STALE_MS - 1)], 1000);
  expect(JSON.parse(out.get(1)!)).toMatchObject({ t: 's', now: 1000, n: 1, p: [] });
  expect(JSON.parse(out.get(2)!).p.map((r: number[]) => r[0])).toEqual([1]);
});

test('a player can send twice what the game sends, and no more', () => {
  const p = player(1, 0);
  let taken = 0;
  // Ten seconds of a client sending twenty a second: the burst, then four a second.
  for (let tick = 0; tick < 20; tick++) {
    for (let i = 0; i < 10; i++) if (spendMessage(p)) taken++;
    refill([p]);
  }
  expect(taken).toBeLessThanOrEqual(MESSAGE_BUDGET + 4 * 10);
  expect(taken).toBeGreaterThanOrEqual(4 * 10);
});

test('only well-formed poses are taken', () => {
  expect(readMessage(JSON.stringify({ t: 'p', p: [1.234, 2, 3, 0.5, 2, 0.1, 0.2] }))).toEqual([1.23, 2, 3, 0.5, 2, 0.1, 0.2]);
  expect(readMessage('{"t":"p","p":[1,2,3]}')).toBeNull();
  expect(readMessage('not json')).toBeNull();
  expect(readMessage(JSON.stringify({ t: 'p', p: [1, 2, 3, 4, 5, 6, 7], pad: 'x'.repeat(300) }))).toBeNull();
  expect(parsePose([Infinity, 0, 0, 0, 0, 0, 0])).toBeNull();
  expect(parsePose([1e9, 0, 0, 0, 0, 0, 0])).toBeNull();
});

test('a watcher stays connected without being placed', () => {
  const p = newPlayer(1, '10.0.0.1', 0);
  hear(p, WATCH, 30_000);
  expect(p.seen).toBe(30_000);
  expect(p.pose).toBeNull();
  hear(p, 'not json', 40_000);
  expect(p.seen).toBe(30_000);
  hear(p, JSON.stringify({ t: 'p', p: [5, 0, 1, 0, -1, 0, 0] }), 50_000);
  expect(p.seen).toBe(50_000);
  expect(p.pose).toEqual([5, 0, 1, 0, -1, 0, 0]);
});

test('a client that floods is told apart from one that only bursts', () => {
  const burst = player(1, 0);
  for (let i = 0; i < MESSAGE_BUDGET + 5; i++) spendMessage(burst);
  expect(flooding(burst)).toBe(false);
  const flood = player(2, 0);
  for (let i = 0; i < 200; i++) spendMessage(flood);
  expect(flooding(flood)).toBe(true);
  // Each tick starts over.
  refill([flood]);
  expect(flooding(flood)).toBe(false);
});

test('one address cannot take the whole relay, and the relay has room for no more than it holds', () => {
  const same = Array.from({ length: MAX_PER_ADDRESS }, (_, i) => player(i + 1, 0, 0, '203.0.113.7'));
  expect(refused(same, '203.0.113.7')).toBe(true);
  expect(refused(same, '203.0.113.8')).toBe(false);
  const full = Array.from({ length: MAX_CLIENTS }, (_, i) => player(i + 1, 0));
  expect(refused(full, '198.51.100.1')).toBe(true);
});

test('a rider on a train SL drives sends its journey, which goes on to the others whole', () => {
  const trip = 4_503_599_627_370_495;
  expect(parsePose([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, trip])).toEqual([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, trip]);
  // A journey only with such a ride, and only a whole number: else the rider is on foot.
  expect(parsePose([10, 1.1, 2, 0.5, 4, 3.25, 0.5, trip])).toEqual([10, 1.1, 2, 0.5, 4, 3.25, 0.5]);
  expect(parsePose([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, 1.5])![4]).toBe(-1);
  expect(parsePose([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5])![4]).toBe(-1);
  expect(parsePose([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, trip, 1])).toBeNull();
  const players: Player[] = [
    { ...newPlayer(1, '10.0.0.1', 0), pose: parsePose([10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, trip]) },
    { ...newPlayer(2, '10.0.0.2', 0), pose: parsePose([12, 1.1, 2, 0.5, -1, 0, 0]) },
  ];
  const rows = (JSON.parse(snapshots(players, 1).get(2)!) as { p: number[][] }).p;
  expect(rows.find((r) => r[0] === 1)).toEqual([1, 10, 1.1, 2, 0.5, RIDE_TRIP, 3.25, 0.5, trip]);
});

test('seeded fuzzing of readMessage and parsePose never throws and upholds bounds', () => {
  let seed = 0x51a7c0de;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rng() * arr.length)];
  let accepted = 0;
  let rejected = 0;
  const badValues: unknown[] = [null, undefined, NaN, Infinity, -Infinity, '12', {}, [], 1e9, -1e9, true, 0.5];

  for (let i = 0; i < 1000; i++) {
    const mode = i % 5;
    let raw: unknown;
    if (mode === 0) {
      // Valid-ish pose with random values.
      const ride = rng() < 0.25 ? RIDE_TRIP : Math.floor(rng() * 120) - 1;
      const base = [
        (rng() - 0.5) * 180000,
        (rng() - 0.5) * 350,
        (rng() - 0.5) * 350,
        (rng() - 0.5) * 180,
        ride,
        (rng() - 0.5) * 350,
        (rng() - 0.5) * 35,
      ];
      if (ride === RIDE_TRIP && rng() < 0.7) base.push(Math.floor(rng() * 1_000_000) + 1);
      raw = JSON.stringify({ t: 'p', p: base });
    } else if (mode === 1) {
      // Corrupted field types and lengths.
      const len = Math.floor(rng() * 11);
      const arr = Array.from({ length: len }, () => (rng() < 0.4 ? pick(badValues) : (rng() - 0.5) * 500));
      raw = JSON.stringify({ t: rng() < 0.8 ? 'p' : 'x', p: arr });
    } else if (mode === 2) {
      // Oversized or malformed JSON strings.
      raw = rng() < 0.5 ? `{"t":"p","p":[0,0,0,0,-1,0,0],"junk":"${'a'.repeat(300)}"}` : '{bad json';
    } else if (mode === 3) {
      raw = JSON.stringify({ t: 'p', p: [10, 1, 2, 0.5, RIDE_TRIP, 0, 0, pick([0, -5, 1.5, Number.MAX_SAFE_INTEGER + 10, '9'])] });
    } else {
      raw = pick(badValues);
    }

    const parsed = readMessage(raw);
    if (parsed === null) {
      rejected++;
      continue;
    }
    accepted++;
    expect(parsed.length === 7 || parsed.length === 8).toBe(true);
    for (const v of parsed) expect(Number.isFinite(v)).toBe(true);
    expect(Math.abs(parsed[0])).toBeLessThanOrEqual(100000);
    expect(Math.abs(parsed[1])).toBeLessThanOrEqual(200);
    expect(Math.abs(parsed[2])).toBeLessThanOrEqual(200);
    expect(Math.abs(parsed[4])).toBeLessThanOrEqual(255);
    if (parsed[4] === RIDE_TRIP) {
      expect(parsed.length).toBe(8);
      expect(Number.isSafeInteger(parsed[7]) && parsed[7]! > 0).toBe(true);
    }
  }
  expect(accepted).toBeGreaterThan(50);
  expect(rejected).toBeGreaterThan(200);
});

test('seeded relay tick simulation preserves budget bounds, self-exclusion and MAX_SENT cap', () => {
  let seed = 99123;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const players: Player[] = Array.from({ length: 65 }, (_, i) => newPlayer(i + 1, `10.0.0.${(i % 10) + 1}`, 0));
  let now = 1000;
  let totalSnapshots = 0;
  let floodWitnesses = 0;

  for (let tick = 0; tick < 30; tick++) {
    now += 500;
    for (const p of players) {
      const sends = rng() < 0.08 ? 28 : Math.floor(rng() * 4);
      for (let s = 0; s < sends; s++) {
        if (spendMessage(p)) {
          hear(p, JSON.stringify({ t: 'p', p: [(rng() - 0.5) * 4000, 1.1, 0, 0, -1, 0, 0] }), now);
        }
      }
      expect(p.budget).toBeGreaterThanOrEqual(0);
      expect(p.budget).toBeLessThanOrEqual(MESSAGE_BUDGET);
      if (flooding(p)) floodWitnesses++;
    }
    const out = snapshots(players, now);
    for (const p of players) {
      const snap = JSON.parse(out.get(p.id)!) as { p: number[][] };
      expect(snap.p.length).toBeLessThanOrEqual(MAX_SENT);
      expect(snap.p.some((r) => r[0] === p.id)).toBe(false);
      totalSnapshots++;
    }
    refill(players);
    for (const p of players) {
      expect(p.budget).toBeGreaterThanOrEqual(0);
      expect(p.budget).toBeLessThanOrEqual(MESSAGE_BUDGET);
      expect(flooding(p)).toBe(false);
    }
  }
  expect(totalSnapshots).toBe(30 * 65);
  expect(floodWitnesses).toBeGreaterThan(0);
});
