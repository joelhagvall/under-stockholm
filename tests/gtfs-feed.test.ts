import { afterAll, afterEach, expect, setSystemTime, test } from 'bun:test';
import { TIMETABLE_ROUTES, type Timetable } from '../server/gtfs';
import { gtfsDepartures, type GtfsOptions, type StaticTry, type TimetableStore } from '../server/gtfsFeed';

const realFetch = globalThis.fetch;
const background = new Set<Promise<unknown>>();
const waitUntil = (task: Promise<unknown>) => { background.add(task); void task.finally(() => background.delete(task)); };
const settle = async () => { while (background.size) await Promise.all([...background]); };
const open = (store: TimetableStore, options: GtfsOptions = {}) => gtfsDepartures(keys, store, () => {}, { waitUntil, ...options });

afterEach(async () => { await settle(); globalThis.fetch = realFetch; });
afterAll(() => { setSystemTime(); });

const HOUR = 60 * 60 * 1000;
const keys = { realtime: 'rt', static: 'static' };

/** A store in memory, as the Durable Object's storage outlives the object. */
function memoryStore(): TimetableStore {
  let attempt: StaticTry | null = null;
  return {
    read: async () => null as Timetable | null,
    write: async () => {},
    readTry: async () => attempt,
    writeTry: async (a) => { attempt = a; },
  };
}

/** Every static download fails, as when SL's export changes or the zip will not read. */
function failingStatic() {
  const calls: number[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).includes('sl.zip')) calls.push(Date.now());
    return new Response('nope', { status: 500 });
  }) as typeof fetch;
  return calls;
}

test('a month of failed timetable downloads stays inside the static quota of 250', async () => {
  const calls = failingStatic();
  const store = memoryStore();
  let clock = Date.UTC(2026, 9, 1);
  // Players ask every 15 s; the object sleeps and wakes again (a fresh closure on the same storage) every hour.
  for (let hour = 0; hour < 31 * 24; hour++) {
    const sl = open(store);
    for (let i = 0; i < 4; i++) {
      setSystemTime(new Date(clock));
      expect(await sl()).toBeNull();
      await settle();
      clock += 15 * 60 * 1000;
    }
  }
  expect(calls.length).toBeLessThan(150);
  // The pause grows to 6 h and stays there.
  const gaps = calls.slice(1).map((t, i) => (t - calls[i]) / HOUR);
  expect(gaps.slice(0, 4)).toEqual([0.75, 1.25, 2.25, 4.25]);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(6.25);
});

test('a restart keeps the pause instead of downloading again at once', async () => {
  const calls = failingStatic();
  const store = memoryStore();
  setSystemTime(new Date(Date.UTC(2026, 9, 1)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
  setSystemTime(new Date(Date.UTC(2026, 9, 1) + 10 * 60 * 1000));
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
});

test('the status says what the store holds and how the downloads went, without starting one', async () => {
  const calls = failingStatic();
  const store = memoryStore();
  setSystemTime(new Date(Date.UTC(2026, 9, 1)));
  expect(await open(store).status()).toEqual({ version: null, fetched: null, tried: null, failures: 0, loading: false });
  expect(calls.length).toBe(0);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const innerFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    await gate;
    return innerFetch(input, init);
  }) as typeof fetch;
  const sl = open(store);
  try {
    await sl();
    expect((await sl.status()).loading).toBe(true);
  } finally {
    release();
  }
  await settle();
  expect(await sl.status()).toEqual({ version: null, fetched: null, tried: Date.UTC(2026, 9, 1), failures: 1, loading: false });
});

test('an old timetable is used for as long as it has trips today, whatever a failed download says', async () => {
  const fetched = Date.UTC(2026, 9, 1, 10);
  const table: Timetable = { version: '2026-10-01', fetched, trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates: ['20261014'], stops: [[9001, 1, 43200, 43200]] }] };
  const store = { ...memoryStore(), read: async () => table };
  const calls = failingStatic();
  const failing = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).includes('TripUpdates') ? new Response(new Uint8Array()) : failing(input)) as typeof fetch;
  // Thirteen days after it came, a day it still runs: served, while a new one is tried for.
  setSystemTime(new Date(Date.UTC(2026, 9, 14, 10)));
  expect(await open(store)()).not.toBeNull();
  await settle();
  expect(calls.length).toBe(1);
  // The day after its last: none.
  setSystemTime(new Date(Date.UTC(2026, 9, 15, 10)));
  expect(await open(store)()).toBeNull();
});

test('a relay told to download less often keeps a day-old timetable without asking', async () => {
  const table: Timetable = { version: '2026-10-01', fetched: Date.UTC(2026, 9, 1, 10), routes: TIMETABLE_ROUTES, trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates: ['20261002'], stops: [[9001, 1, 43200, 43200]] }] };
  const store = { ...memoryStore(), read: async () => table };
  const calls = failingStatic();
  const failing = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).includes('TripUpdates') ? new Response(new Uint8Array()) : failing(input)) as typeof fetch;
  setSystemTime(new Date(Date.UTC(2026, 9, 2, 12)));
  await open(store, { every: 7 * 24 * HOUR })();
  await settle();
  expect(calls.length).toBe(0);
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
});

test('a stored timetable built for an older set of routes is refreshed at once while still serving existing lines', async () => {
  const table: Timetable = { version: '2026-10-01', fetched: Date.UTC(2026, 9, 1, 10), routes: '10,11,13,14,17,18,19', trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates: ['20261001'], stops: [[9001, 1, 43200, 43200]] }] };
  const store = { ...memoryStore(), read: async () => table };
  const calls = failingStatic();
  const failing = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).includes('TripUpdates') ? new Response(new Uint8Array()) : failing(input)) as typeof fetch;
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 11)));
  // Fresh by age, but missing newly added routes: existing trips still serve while a fresh download starts.
  expect(await open(store, { every: 7 * 24 * HOUR })()).not.toBeNull();
  await settle();
  expect(calls.length).toBe(1);
});

test('the first failed download of a row is told, and so is the one that ends it', async () => {
  const told: string[] = [];
  const alert = (title: string) => { told.push(title); };
  failingStatic();
  const store = memoryStore();
  let clock = Date.UTC(2026, 9, 1);
  for (let i = 0; i < 3; i++) {
    setSystemTime(new Date(clock));
    await open(store, { alert })();
    await settle();
    clock += 7 * HOUR;
  }
  expect(told).toEqual(['Under Stockholm: SL timetable download failed']);
});

test('a row of failed downloads is told again once the timetable in has two service days left', async () => {
  const told: string[] = [];
  const alert = (_: string, text: string) => { told.push(text); };
  const table: Timetable = { version: '2026-10-01', fetched: Date.UTC(2026, 9, 1, 10), trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates: ['20261010'], stops: [[9001, 1, 43200, 43200]] }] };
  const store = { ...memoryStore(), read: async () => table };
  const calls = failingStatic();
  const failing = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).includes('TripUpdates') ? new Response(new Uint8Array()) : failing(input)) as typeof fetch;
  // Every 7 h from the 2nd to the 10th: the first failure is told, then the first with two days or fewer left (the 8th).
  for (let clock = Date.UTC(2026, 9, 2, 10); clock < Date.UTC(2026, 9, 10, 20); clock += 7 * HOUR) {
    setSystemTime(new Date(clock));
    await open(store, { alert })();
    await settle();
  }
  expect(calls.length).toBeGreaterThan(20);
  expect(told.length).toBe(2);
  expect(told.every((t) => t.includes('trips until 2026-10-10'))).toBe(true);
});

test('static downloads wait a full 24 h instead of double-downloading on the same calendar day', async () => {
  const table: Timetable = { version: '2026-10-01', fetched: Date.UTC(2026, 9, 1, 10), routes: TIMETABLE_ROUTES, trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates: ['20261002'], stops: [[9001, 1, 43200, 43200]] }] };
  const store = { ...memoryStore(), read: async () => table };
  const calls = failingStatic();
  const failing = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).includes('TripUpdates') ? new Response(new Uint8Array()) : failing(input)) as typeof fetch;
  // 22 h later: still fresh, no second download.
  setSystemTime(new Date(Date.UTC(2026, 9, 2, 8)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(0);
  // 24 h later: due.
  setSystemTime(new Date(Date.UTC(2026, 9, 2, 10)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
});

test('HTTP 429 backs off 24 h when a healthy timetable is cached (and 12 h when empty), persisting across restarts and staying under Bronze 50/month', async () => {
  const alerts: string[] = [];
  const calls: number[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).includes('TripUpdates')) return new Response(new Uint8Array());
    calls.push(Date.now());
    return new Response('{"errorMessage":"Key \'static\' has exceeded its quota."}', { status: 429 });
  }) as typeof fetch;

  // With >2 days of cached trips left: 24 h pause across restarts (<= 31 calls in a month).
  const dates = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 9, 1 + i));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  });
  const table: Timetable = { version: '2026-10-01', fetched: Date.UTC(2026, 9, 1, 6), routes: TIMETABLE_ROUTES, trips: [{ id: 'A', line: '11', direction: 1, destination: 'Akalla', dates, stops: [[9001, 1, 43200, 43200]] }] };
  const holdStore = { ...memoryStore(), read: async () => table };
  for (let h = 0; h < 30 * 24; h += 2) {
    setSystemTime(new Date(Date.UTC(2026, 9, 2, 6) + h * HOUR));
    await open(holdStore, { alert: (_t, text) => alerts.push(text) })();
    await settle();
  }
  expect(calls.length).toBeLessThanOrEqual(30);
  expect(alerts.length).toBe(1);
  expect(alerts[0]).toContain('429 (quota exceeded)');
  expect(alerts[0]).toContain('after 24 h');
  expect(alerts[0]).not.toContain('Key \'static\'');

  // Without a cached timetable: 12 h pause across restarts.
  calls.length = 0;
  alerts.length = 0;
  const emptyStore = memoryStore();
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 0)));
  await open(emptyStore, { alert: (_t, text) => alerts.push(text) })();
  await settle();
  expect(calls.length).toBe(1);
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 11)));
  await open(emptyStore)();
  await settle();
  expect(calls.length).toBe(1);
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 13)));
  await open(emptyStore)();
  await settle();
  expect(calls.length).toBe(2);
  expect(alerts[0]).toContain('after 12 h');
});

test('Retry-After longer than default backoff is respected across restarts', async () => {
  const calls: number[] = [];
  globalThis.fetch = (async () => {
    calls.push(Date.now());
    return new Response('slow down', { status: 503, headers: { 'retry-after': String(10 * 3600) } });
  }) as typeof fetch;
  const store = memoryStore();
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 0)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 9)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(1);
  setSystemTime(new Date(Date.UTC(2026, 9, 1, 11)));
  await open(store)();
  await settle();
  expect(calls.length).toBe(2);
});
