import { expect, test } from 'bun:test';
import { STOCKHOLM, stockholm, stockholmEpoch } from '../src/game/clock';

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: STOCKHOLM.timeZone, hourCycle: 'h23', weekday: 'short',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});
const byDatabase = (epoch: number): string => {
  const p = Object.fromEntries(format.formatToParts(new Date(epoch * 1000)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.weekday} ${Number(p.hour)}:${Number(p.minute)}:${Number(p.second)}`;
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const byRule = (epoch: number): string => {
  const c = stockholm(epoch);
  return `${c.year}-${c.month}-${c.day} ${DAYS[c.weekday]} ${c.hour}:${c.minute}:${c.second}`;
};

test('the clock is the time zone database\'s, to the second where the clocks change and through every year', () => {
  let changes = 0;
  for (let year = 1996; year <= 2045; year++) {
    // Twice a day or so, at an odd step so that every hour of the day comes up.
    for (let t = Date.UTC(year, 0, 1) / 1000; t < Date.UTC(year + 1, 0, 1) / 1000; t += 41_017) if (byRule(t) !== byDatabase(t)) throw new Error(`${byRule(t)} should be ${byDatabase(t)}`);
    for (const month of [2, 9]) {
      for (let day = 25; day <= 31; day++) {
        const change = Date.UTC(year, month, day, 1) / 1000;
        for (const t of [change - 3600, change - 1, change, change + 1, change + 3600]) expect(byRule(t)).toBe(byDatabase(t));
        if (stockholm(change).hour - stockholm(change - 1).hour !== 1) changes++;
      }
    }
  }
  // Two each year were really there to be tested.
  expect(changes).toBe(100);
});

test('a local time and its instant agree on both sides of a change', () => {
  expect(stockholmEpoch(2026, 3, 29, 1, 59, 59) + 1).toBe(stockholmEpoch(2026, 3, 29, 3));
  expect(stockholmEpoch(2026, 10, 25, 3) - stockholmEpoch(2026, 10, 25, 1, 59, 59)).toBe(3601 + 3600);
  for (const [m, d, h] of [[3, 29, 1], [3, 29, 3], [7, 1, 12], [10, 25, 0], [10, 25, 4], [12, 31, 23]]) {
    const c = stockholm(stockholmEpoch(2026, m, d, h, 30));
    expect([c.month, c.day, c.hour, c.minute]).toEqual([m, d, h, 30]);
  }
});
