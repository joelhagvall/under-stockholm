import { expect, test } from 'bun:test';
import { boardEta, LastTrainCache, stationBanner } from '../src/game/departures';

test('boardEta formats imminent, minute and distant departures consistently', () => {
  const noon = 12 * 3600;
  expect(boardEta(10, noon)).toBe('Nu');
  expect(boardEta(19.9, noon)).toBe('Nu');
  expect(boardEta(20, noon)).toBe('1 min');
  expect(boardEta(61, noon)).toBe('2 min');
  expect(boardEta(45 * 60, noon)).toBe('45 min');
  expect(boardEta(60 * 60, noon)).toMatch(/^\d{2}:\d{2}$/);
});

test('stationBanner shows lifeYear when active and rotates last-train, disruptions and warnings every 6 s', () => {
  expect(stationBanner(0, 1984, 'T-Centralen', ['10'], [], [], 'Sista tåg')).toBe('1984');
  const disruptions = [{ id: 1, header: 'Signalfel', summary: '', stations: ['T-Centralen'], lines: ['10'], weight: 1 }];
  const warnings = [{ header: 'Snövarning' }];
  expect(stationBanner(0, null, 'T-Centralen', ['10'], disruptions, warnings, 'Sista tåg 01:00')).toBe('Sista tåg 01:00');
  expect(stationBanner(6, null, 'T-Centralen', ['10'], disruptions, warnings, 'Sista tåg 01:00')).toBe('Signalfel');
  expect(stationBanner(12, null, 'T-Centralen', ['10'], disruptions, warnings, 'Sista tåg 01:00')).toBe('Snövarning');
  expect(stationBanner(0, null, 'Akalla', ['11'], disruptions, [], undefined)).toBeUndefined();
});

test('LastTrainCache reuses lookups within 60 s and refreshes once expired or passed', () => {
  const cache = new LastTrainCache();
  let calls = 0;
  const lookup = (_t: number) => { calls++; return 120; };
  expect(cache.get(1000, 1, 1, lookup)).toBe(1120);
  expect(cache.get(1030, 1, 1, lookup)).toBe(1120);
  expect(calls).toBe(1);
  // After 61 s, refreshes.
  expect(cache.get(1061, 1, 1, lookup)).toBe(1181);
  expect(calls).toBe(2);
  // Once past the cached departure time, refreshes even if < 60 s.
  expect(cache.get(1190, 1, 1, lookup)).toBe(1310);
  expect(calls).toBe(3);
});
