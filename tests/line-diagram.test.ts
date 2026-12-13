import { expect, test } from 'bun:test';
import { routeStations } from '../src/game/routes';
import { lineDiagram, mergedDiagram } from '../src/game/lineDiagram';
import { COMMUTER_LINE, GNESTA_LINE } from '../src/game/lines/commuter';
import { TRAM_LINE } from '../src/game/lines/tvarbanan';

const line = COMMUTER_LINE;
const d = lineDiagram(line, line.routes.map((_, r) => routeStations(line, r)));
const at = (name: string) => d.stops[line.stations.findIndex((s) => s.name === name)];

test('the commuter trains are drawn straight: Citybanan across the middle, a step per station', () => {
  for (const name of ['Stockholm Odenplan', 'Stockholm City', 'Stockholms södra', 'Årstaberg', 'Älvsjö']) expect(at(name).level).toBe(0);
  expect(at('Stockholm City').u - at('Stockholm Odenplan').u).toBe(1);
  // Every station has a place of its own.
  const spots = new Set(d.stops.map((s) => `${s.u}:${s.level}`));
  expect(spots.size).toBe(line.stations.length);
});

test('where the routes part, their branches step apart, and the ones they share carry on', () => {
  // North: Bålsta's branch leaves at Odenplan, Uppsala's and Märsta's part at Upplands Väsby.
  expect(at('Solna').level).not.toBe(at('Sundbyberg').level);
  expect(at('Upplands Väsby').level).toBe(at('Solna').level);
  expect(new Set([at('Knivsta').level, at('Rosersberg').level, at('Spånga').level]).size).toBe(3);
  // South: Södertälje's and Nynäshamn's branches part at Älvsjö.
  expect(at('Huddinge').level).not.toBe(at('Handen').level);
  for (const name of ['Uppsala C', 'Märsta', 'Bålsta', 'Södertälje centrum', 'Nynäshamn']) expect(at(name).terminal).toBe(true);
  expect(d.named.has(line.stations.findIndex((s) => s.name === 'Älvsjö'))).toBe(true);
});

test('route 48 merges onto the commuter diagram at Södertälje hamn without collisions', () => {
  const m = mergedDiagram([
    { line: COMMUTER_LINE, routes: COMMUTER_LINE.routes.map((_, r) => routeStations(COMMUTER_LINE, r)) },
    { line: GNESTA_LINE, routes: GNESTA_LINE.routes.map((_, r) => routeStations(GNESTA_LINE, r)) },
  ]);
  const stop = (name: string) => m.stops[m.names.indexOf(name)];
  // 50 commuter + 4 Gnesta-only stations = 54 unique stations, every one at its own (u, level) cell.
  expect(m.stops.length).toBe(54);
  expect(new Set(m.stops.map((s) => `${s.u}:${s.level}`)).size).toBe(54);
  expect(stop('Gnesta').terminal).toBe(true);
  expect(stop('Gnesta').level).toBe(0);
  expect(stop('Gnesta').u).toBe(stop('Södertälje hamn').u + 4);
  expect(m.named.has(m.names.indexOf('Gnesta'))).toBe(true);
  // Shared stations map onto the primary line's stops rather than duplicating them.
  const gnestaMap = m.stationMap[1];
  expect(m.names[gnestaMap[GNESTA_LINE.stations.findIndex((s) => s.name === 'Södertälje hamn')]]).toBe('Södertälje hamn');
  expect(m.names[gnestaMap[GNESTA_LINE.stations.findIndex((s) => s.name === 'Södertälje centrum')]]).toBe('Södertälje centrum');
});

test('Tvärbanan (lines 30 and 31) lays out all 28 stops cleanly with Sickla east-first and fork at Norra Ulvsunda', () => {
  const td = lineDiagram(TRAM_LINE, TRAM_LINE.routes.map((_, r) => routeStations(TRAM_LINE, r)));
  expect(td.stops.length).toBe(28);
  expect(new Set(td.stops.map((s) => `${s.u}:${s.level}`)).size).toBe(28);
  expect(td.eastFirst).toBe(true);
  const stopOf = (name: string) => td.stops[TRAM_LINE.stations.findIndex((s) => s.name === name)];
  expect(stopOf('Sickla').terminal).toBe(true);
  expect(stopOf('Solna station').terminal).toBe(true);
  expect(stopOf('Bromma flygplats').terminal).toBe(true);
  expect(stopOf('Karlsbodavägen').level).not.toBe(stopOf('Bromma Blocks').level);
});
