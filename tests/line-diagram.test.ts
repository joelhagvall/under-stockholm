import { expect, test } from 'bun:test';
import { routeStations } from '../src/game/routes';
import { lineDiagram } from '../src/game/lineDiagram';
import { COMMUTER_LINE } from '../src/game/lines/commuter';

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
