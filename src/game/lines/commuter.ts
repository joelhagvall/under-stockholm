import text from '../i18n/sv.json';
import { mix, rgb } from '../gfx/color';
import { JUNCTION_RUN } from '../layout';
import type { LineDef } from '../line';
import { coolLamp, grain, pattern, tiles, warmLamp, type Theme } from './theme';

/*
 * The commuter trains, pendeltåg: routes 40 (Uppsala C to Södertälje centrum), 41 (Märsta to Södertälje centrum) and
 * 43 (Bålsta to Nynäshamn), listed from the north so that the line runs south along +x. The three share Citybanan,
 * Stockholm Odenplan to Älvsjö; 43 leaves it at Odenplan for Sundbyberg and Bålsta and at Älvsjö for Nynäshamn, 40
 * and 41 together run north by Solna to Upplands Väsby, where 40 turns off by Arlanda for Uppsala, and south to
 * Södertälje. Route 48, Södertälje centrum to Gnesta, shares no station with 43, so it is a line of its own that
 * calls at this line's Södertälje centrum and Södertälje hamn (`GNESTA_LINE`). The 43X and the other express runs that
 * pass stations without calling are left out: every station is served by one of the routes here.
 *
 * Real distances are compressed harder than the metro's (`gap`), and the trains run faster between stations
 * (`speed`). Almost every station lies in the open, on an island platform under its own roof (`lines/canopies.ts`);
 * the four underground are Citybanan's two rock stations, Stockholms södra under the houses of Södermalm and Arlanda
 * C under the airport. Boardings are SL's winter weekday figures where Wikipedia gives them, otherwise estimates.
 */

/** A ticket hall's walls: large enamelled panels in the station's colour, over a darker plinth. */
const panels = (panel: number, low: number, seed: number): Theme =>
  tiles(0x55585c, seed % 2 ? warmLamp : coolLamp, { tile: panel, low, dado: 1.1, seed, size: 0.6, ceiling: 0xe8e8e4 });

// Stockholm City (2017): a long hall of pale panels under a flat white ceiling, a warm stone floor, and the glass walls
// along the platform edges (see `details/commuter.ts`).
const city = tiles(0x5c5852, warmLamp, { tile: 0xd9d6cf, low: 0x8a8379, dado: 0.9, seed: 301, size: 1.2, ceiling: 0xf2f1ec });
// Stockholm Odenplan (2017): white walls under a grey ribbed vault, over a pale green-grey stone floor.
const odenplan = tiles(0x5a5e5c, coolLamp, { tile: 0xeceeec, low: 0xb7bdb8, dado: 0.6, seed: 302, size: 1.0, ceiling: 0x8f9396 });
// Stockholms södra (1989): white tiles under a flat ceiling, square columns, a floor laid in a rose pattern.
const sodra = tiles(0x5a5654, warmLamp, { tile: 0xe9e6e0, low: 0x6f6a66, dado: 1.2, seed: 303, size: 0.15, ceiling: 0xe4e2dc });
// Arlanda C (1999): a dark ceiling set with round lights, dark columns, and a floor of golden wood.
const arlanda: Theme = pattern(0x4a4236, warmLamp, (p) => (p.y > 4.2 ? mix(rgb(0x262628), rgb(0x343436), grain(p, 304)) : mix(rgb(0xb9b4aa), rgb(0xd6d1c6), grain(p, 305))));

export const COMMUTER_LINE: LineDef = {
  id: 'commuter',
  mode: 'rail',
  bullets: ['40', '41', '43'],
  name: 'Pendeltåg',
  color: '#f266a6',
  trains: 7,
  speed: 33,
  overhead: true,
  diagram: true,
  routes: [
    { number: '41', outbound: 'Södertälje centrum', inbound: 'Märsta' },
    { number: '40', outbound: 'Södertälje centrum', inbound: 'Uppsala C', shifted: true },
    { number: '43', outbound: 'Nynäshamn', inbound: 'Bålsta', shifted: true },
  ],
  stations: [
    // Route 40 from Uppsala C, by Arlanda.
    { name: 'Uppsala C', map: [-0.027, -0.935], sl: 6086, riders: 7100, architecture: 'tiles', exits: 'Uppsala C · Centralpassagen', halls: [{ end: 'inbound', from: 12, down: true, beside: 'both', exits: 'Centralpassagen' }], branch: '40', open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xe4e0d6, 0x6a5a48, 201) },
    { name: 'Knivsta', map: [0.124, -0.67], sl: 6092, riders: 2500, gap: 1800, architecture: 'tiles', exits: 'Knivsta centrum', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '40', open: true, theme: panels(0xe8dfb8, 0x7a6a3a, 202) },
    // Arlanda C (1999): a rock station under the airport's terminals.
    { name: 'Arlanda C', map: [0.304, -0.539], sl: 9511, riders: 2000, gap: 1800, rise: 16, architecture: 'tiles', exits: 'Arlanda · Terminal 2–5', halls: [{ end: 'inbound', exits: 'Sky City · Terminal 5' }, { end: 'outbound', exits: 'Terminal 2 · Terminal 3' }], branch: '40', transfer: text.announcements.airportTransfer, look: { ceiling: 'flat', floor: 0xc9a25a, columns: 'round', columnColor: 0x2c2c2e }, theme: arlanda },
    // Route 41 from Märsta.
    { name: 'Märsta', map: [0.204, -0.469], sl: 9500, riders: 6500, architecture: 'tiles', exits: 'Märsta centrum · Bussterminal', halls: [{ end: 'inbound', from: 50, down: true, beside: 1, exits: 'Stationsgatan' }], branch: '41', open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xd8e2e0, 0x3f6a72, 203) },
    { name: 'Rosersberg', map: [0.22, -0.37], sl: 9501, riders: 1200, gap: 1350, architecture: 'tiles', exits: 'Rosersberg', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '41', open: true, theme: panels(0xd6e2d2, 0x3f6a48, 204) },
    // Routes 40 and 41 together toward the city.
    { name: 'Upplands Väsby', map: [0.227, -0.229], sl: 9502, riders: 9000, gap: JUNCTION_RUN, architecture: 'tiles', exits: 'Upplands Väsby centrum · Bussterminal', halls: [{ end: 'outbound', from: -55, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xdbe2ec, 0x2f5f9a, 205) },
    { name: 'Rotebro', map: [0.226, -0.121], sl: 9503, riders: 3700, gap: 1300, architecture: 'tiles', exits: 'Rotebro', halls: [{ end: 'outbound', from: 40, down: true, beside: 1 }, { end: 'inbound', from: -60, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xe6dcd8, 0x9a3a32, 206) },
    { name: 'Norrviken', map: [0.23, -0.077], sl: 9504, riders: 2000, gap: 800, architecture: 'tiles', exits: 'Norrviken', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: ['40', '41'], open: true, theme: panels(0xdde4ea, 0x2f6a9a, 207) },
    { name: 'Häggvik', map: [0.236, -0.046], sl: 9505, riders: 2700, gap: 700, architecture: 'tiles', exits: 'Häggvik', halls: [{ end: 'outbound', from: -60, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xe0e4ea, 0x3a5a8a, 208) },
    { name: 'Sollentuna', map: [0.249, -0.013], sl: 9506, riders: 10200, gap: 750, architecture: 'tiles', exits: 'Sollentuna centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1, exits: 'Sollentuna centrum' }, { end: 'inbound', from: -60, down: true, beside: 2, exits: 'Turebergs torg' }], branch: ['40', '41'], open: true, theme: panels(0xe8e0d4, 0x9a3a2e, 209) },
    { name: 'Helenelund', map: [0.278, 0.078], sl: 9507, riders: 5400, gap: 850, architecture: 'tiles', exits: 'Helenelund', halls: [{ end: 'outbound', from: -60, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xe4dcd8, 0x8a3a3a, 210) },
    { name: 'Ulriksdal', map: [0.374, 0.225], sl: 9508, riders: 3600, gap: 1100, architecture: 'tiles', exits: 'Ulriksdal · Ritorp', halls: [{ end: 'outbound', from: 30, down: true, beside: 1 }], branch: ['40', '41'], open: true, theme: panels(0xd8e8ee, 0x3a8ab0, 211) },
    { name: 'Solna', map: [0.403, 0.31], sl: 9509, riders: 11000, gap: 750, architecture: 'tiles', exits: 'Råsundavägen · Arenastaden', halls: [{ end: 'inbound', from: -60, down: true, beside: 2, exits: 'Råsundavägen' }, { end: 'inbound', exits: 'Målbron · Arenastaden' }], branch: ['40', '41'], open: true, transfer: text.announcements.tvarbanaTransfer, theme: panels(0xd8e6dc, 0x2e6a4a, 212) },
    // Route 43 from Bålsta.
    { name: 'Bålsta', map: [-0.222, -0.196], sl: 9710, riders: 2000, architecture: 'tiles', exits: 'Bålsta centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xe6d6cc, 0x8a4a32, 213) },
    { name: 'Bro', map: [-0.125, -0.075], sl: 9711, riders: 2000, gap: 1800, architecture: 'tiles', exits: 'Bro centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, theme: panels(0xe2d8d0, 0x9a4a3a, 214) },
    { name: 'Kungsängen', map: [-0.006, -0.027], sl: 9700, riders: 4200, gap: 1750, architecture: 'tiles', exits: 'Kungsängens centrum', halls: [{ end: 'outbound' }], branch: '43', open: true, theme: panels(0xe8dcd4, 0x7a2a3a, 215) },
    { name: 'Kallhäll', map: [0.05, 0.018], sl: 9701, riders: 3900, gap: 1150, architecture: 'tiles', exits: 'Kallhälls centrum · Bussterminal', halls: [{ end: 'inbound' }], branch: '43', open: true, theme: panels(0xe8dcc4, 0xb0703a, 216) },
    { name: 'Jakobsberg', map: [0.062, 0.103], sl: 9702, riders: 10200, gap: 1050, architecture: 'tiles', exits: 'Jakobsbergs centrum · Kvarnplan', halls: [{ end: 'outbound', from: 25, down: true, beside: 1, exits: 'Jakobsbergs centrum' }, { end: 'outbound', from: -60, down: true, beside: 2, exits: 'Söderhöjden' }], branch: '43', open: true, theme: panels(0xe0e4e6, 0x4a5a6a, 217) },
    { name: 'Barkarby', map: [0.088, 0.153], sl: 9703, riders: 4400, gap: 900, architecture: 'tiles', exits: 'Barkarbybron · Barkarbystaden', halls: [{ end: 'outbound', exits: 'Barkarbybron' }], branch: '43', open: true, theme: panels(0xe4ded4, 0x6a5a4a, 218) },
    { name: 'Spånga', map: [0.135, 0.237], sl: 9704, riders: 7900, gap: 950, architecture: 'tiles', exits: 'Spånga stationsplan · Solhöjden', halls: [{ end: 'outbound', exits: 'Spånga stationsplan' }], branch: '43', open: true, theme: panels(0xe8dcc8, 0xb0602a, 219) },
    { name: 'Sundbyberg', map: [0.27, 0.345], sl: 9325, riders: 9200, gap: 1250, architecture: 'tiles', exits: 'Sundbybergs torg · Tunnelbana', halls: [{ end: 'outbound', from: 5, down: true, beside: 1 }], branch: '43', open: true, walkway: 'Sundbybergs centrum', transfer: text.announcements.sundbybergCommuterTransfer, theme: panels(0xd8e2ee, 0x2a5a9a, 220) },
    // Citybanan and the trunk south to Älvsjö, every route.
    { name: 'Stockholm Odenplan', map: [0.462, 0.39], sl: 1079, riders: 20000, gap: JUNCTION_RUN, rise: 21, architecture: 'tiles', exits: 'Odenplan · Vanadisvägen', halls: [{ end: 'outbound', corridor: 30, exits: 'Odenplan' }, { end: 'inbound', exits: 'Dalagatan · Vanadisvägen' }], walkway: 'Odenplan', transfer: text.announcements.metroTransfer, look: { ceiling: 'vault', floor: 0xa9b2aa, columns: 'none' }, theme: odenplan },
    { name: 'Stockholm City', map: [0.505, 0.462], sl: 1080, riders: 60000, gap: 700, rise: 31, architecture: 'tiles', exits: 'Vasaplan · Centralplan', halls: [{ end: 'inbound', incline: true, exits: 'Vasaplan' }, { end: 'outbound', exits: 'Centralplan · Stockholm C' }], walkway: 'T-Centralen', transfer: text.announcements.cityTransfer, look: { ceiling: 'flat', floor: 0xa98d6c, columns: 'none' }, theme: city },
    { name: 'Stockholms södra', map: [0.529, 0.574], sl: 9530, riders: 16900, gap: 750, rise: 8, architecture: 'tiles', exits: 'Swedenborgsgatan · Rosenlundsgatan', halls: [{ end: 'outbound', exits: 'Swedenborgsgatan' }, { end: 'inbound', exits: 'Rosenlundsgatan' }], look: { ceiling: 'flat', floor: 0xc9a89a, columns: 'square', columnColor: 0xe0dcd4 }, theme: sodra },
    { name: 'Årstaberg', map: [0.458, 0.657], sl: 9531, riders: 8300, gap: 850, architecture: 'tiles', exits: 'Årstaberg · Liljeholmen', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], open: true, transfer: text.announcements.tvarbanaTransfer, theme: panels(0xdce0ea, 0x2a3a8a, 221) },
    { name: 'Älvsjö', map: [0.416, 0.773], sl: 9529, riders: 14300, gap: 850, architecture: 'tiles', exits: 'Älvsjö centrum · Stockholmsmässan', halls: [{ end: 'inbound', exits: 'Älvsjö broväg' }], open: true, theme: panels(0xd8e6dc, 0x2e7a4a, 222) },
    // Routes 40 and 41 toward Södertälje.
    { name: 'Stuvsta', map: [0.39, 0.916], sl: 9528, riders: 3300, gap: JUNCTION_RUN, architecture: 'tiles', exits: 'Stuvsta', halls: [{ end: 'inbound', from: 25, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xd8e6e2, 0x2a7a6a, 223) },
    { name: 'Huddinge', map: [0.351, 1.008], sl: 9527, riders: 6000, gap: 750, architecture: 'tiles', exits: 'Huddinge centrum · Bussterminal', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], branch: ['40', '41'], open: true, theme: panels(0xeadcc8, 0xc0602a, 224) },
    { name: 'Flemingsberg', map: [0.302, 1.056], sl: 9526, riders: 9000, gap: 850, architecture: 'tiles', exits: 'Flemingsberg · Huddinge sjukhus', halls: [{ end: 'outbound', exits: 'Huddinge sjukhus · Södertörns högskola' }], branch: ['40', '41'], open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xe8e8e6, 0x2a4a7a, 225) },
    { name: 'Tullinge', map: [0.238, 1.075], sl: 9525, riders: 4400, gap: 950, architecture: 'tiles', exits: 'Tullinge centrum', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: ['40', '41'], open: true, theme: panels(0xd8e4ee, 0x4a8ab8, 226) },
    { name: 'Tumba', map: [0.139, 1.067], sl: 9524, riders: 7500, gap: 1100, architecture: 'tiles', exits: 'Tumba centrum · Bussterminal', halls: [{ end: 'outbound', exits: 'Tumba centrum' }], branch: ['40', '41'], open: true, theme: panels(0xd8e6da, 0x2a6a3a, 227) },
    { name: 'Rönninge', map: [0.026, 1.053], sl: 9523, riders: 2600, gap: 1300, architecture: 'tiles', exits: 'Rönninge centrum', halls: [{ end: 'inbound', from: -60, down: true, beside: 2 }], branch: ['40', '41'], open: true, theme: panels(0xeedccc, 0xc0703a, 228) },
    { name: 'Östertälje', map: [-0.073, 1.059], sl: 9522, riders: 3000, gap: 1350, architecture: 'tiles', exits: 'Östertälje', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], branch: ['40', '41'], open: true, theme: panels(0xe8d8d4, 0xa0322a, 229) },
    { name: 'Södertälje hamn', map: [-0.085, 1.072], sl: 9521, riders: 3600, gap: JUNCTION_RUN, architecture: 'tiles', exits: 'Södertälje hamn · Bussterminal', halls: [{ end: 'inbound' }], branch: ['40', '41'], open: true, transfer: text.announcements.gnestaTransfer, theme: panels(0xe6d8cc, 0x8a3a2a, 230) },
    { name: 'Södertälje centrum', map: [-0.116, 1.029], sl: 9520, riders: 6700, gap: 750, architecture: 'tiles', exits: 'Södertälje centrum · Stationsplan', halls: [{ end: 'outbound', exits: 'Stationsplan' }], branch: ['40', '41'], open: true, theme: panels(0xeee4c8, 0xa83a2a, 231) },
    // Route 43 toward Nynäshamn.
    { name: 'Farsta strand', map: [0.688, 0.952], sl: 9180, riders: 4600, gap: JUNCTION_RUN, architecture: 'tiles', exits: 'Farsta strand · Tunnelbana', halls: [{ end: 'outbound', from: 30, down: true, beside: 1, exits: 'Tunnelbana' }, { end: 'outbound', exits: 'Farstanäset' }], branch: '43', open: true, transfer: text.announcements.metroTransfer, theme: panels(0xdde2e6, 0x3a4a5a, 232),
      // Its own roof: the green line's Farsta strand has another under the same name in `OPEN_ROOFS`.
      canopy: { roof: 'flat', cover: [0, 0.5], under: 0x3a3a3c, eaves: 0x2a2a2c, posts: 0x2a2a2c, floor: 0x8a8a86 } },
    { name: 'Trångsund', map: [0.709, 1.016], sl: 9732, riders: 2200, gap: 750, architecture: 'tiles', exits: 'Trångsunds centrum', halls: [{ end: 'inbound' }], branch: '43', open: true, theme: panels(0xd8e0ee, 0x2a4aa0, 233) },
    { name: 'Skogås', map: [0.747, 1.025], sl: 9731, riders: 4400, gap: 700, architecture: 'tiles', exits: 'Skogås centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1, exits: 'Skogås centrum' }, { end: 'inbound', from: -60, down: true, beside: 2 }], branch: '43', open: true, theme: panels(0xeedcd8, 0xb03a2a, 234) },
    { name: 'Vega', map: [0.693, 1.117], sl: 9733, riders: 1700, gap: 1050, architecture: 'tiles', exits: 'Vega', halls: [{ end: 'outbound' }], branch: '43', open: true, theme: panels(0xe6e2da, 0x6a6a62, 235) },
    { name: 'Handen', map: [0.688, 1.159], sl: 9730, riders: 7500, gap: 750, architecture: 'tiles', exits: 'Haninge centrum · Bussterminal', halls: [{ end: 'inbound', exits: 'Haninge centrum' }, { end: 'outbound', exits: 'Handen' }], branch: '43', open: true, theme: panels(0xd8e8e0, 0x2a7a5a, 236) },
    { name: 'Jordbro', map: [0.663, 1.222], sl: 9729, riders: 3700, gap: 950, architecture: 'tiles', exits: 'Jordbro centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }, { end: 'inbound', from: -60, down: true, beside: 2 }], branch: '43', open: true, theme: panels(0xdae2ec, 0x3a5a8a, 237) },
    { name: 'Västerhaninge', map: [0.623, 1.27], sl: 9728, riders: 4500, gap: 850, architecture: 'tiles', exits: 'Västerhaninge centrum', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, theme: panels(0xd6e6e4, 0x2a7a7a, 238) },
    { name: 'Krigslida', map: [0.561, 1.307], sl: 9727, riders: 600, gap: 850, architecture: 'tiles', exits: 'Krigslida', halls: [{ end: 'inbound', from: -60, down: true, beside: 2 }], branch: '43', open: true, theme: panels(0xe2e4e6, 0x4a5058, 239) },
    { name: 'Tungelsta', map: [0.526, 1.325], sl: 9726, riders: 400, gap: 650, architecture: 'tiles', exits: 'Tungelsta', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, theme: panels(0xe8e4d4, 0x8a7a3a, 240) },
    { name: 'Hemfosa', map: [0.43, 1.405], sl: 9725, riders: 150, gap: 1350, architecture: 'tiles', exits: 'Hemfosa', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, theme: panels(0xe0e6dc, 0x4a6a3a, 241) },
    { name: 'Segersäng', map: [0.368, 1.492], sl: 9724, riders: 300, gap: 1350, architecture: 'tiles', exits: 'Segersäng', halls: [{ end: 'outbound', from: -60, down: true, beside: 2 }], branch: '43', open: true, theme: panels(0xe6e0d6, 0x6a5a4a, 242) },
    { name: 'Ösmo', map: [0.346, 1.591], sl: 9723, riders: 1100, gap: 1350, architecture: 'tiles', exits: 'Ösmo centrum', halls: [{ end: 'outbound' }], branch: '43', open: true, theme: panels(0xeee2c0, 0x9a7a2a, 243) },
    { name: 'Nynäsgård', map: [0.415, 1.742], sl: 9722, riders: 1000, gap: 1800, architecture: 'tiles', exits: 'Nynäsgård', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, theme: panels(0xdee4de, 0x4a5a4a, 244) },
    { name: 'Gröndalsviken', map: [0.405, 1.774], sl: 9721, riders: 700, gap: 700, architecture: 'tiles', exits: 'Gröndalsviken', halls: [{ end: 'outbound', from: -60, down: true, beside: 2 }], branch: '43', open: true, theme: panels(0xdce4ea, 0x3a5a7a, 245) },
    { name: 'Nynäshamn', map: [0.427, 1.768], sl: 9720, riders: 900, gap: 600, architecture: 'tiles', exits: 'Nynäshamn · Färjeterminal', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], branch: '43', open: true, transfer: text.announcements.ferryTransfer, theme: panels(0xeee2bc, 0x9a5a2a, 246) },
  ],
};

/**
 * Route 48, from Gnesta to Södertälje centrum, calling at the main line's Södertälje hamn and centrum on its own tracks
 * beside theirs (see `LANE`). A line of its own only in the game's model: to the player it is the commuter trains, by
 * the same name, colour and sign.
 */
export const GNESTA_LINE: LineDef = {
  id: 'gnesta',
  mode: 'rail',
  bullets: ['48'],
  name: 'Pendeltåg',
  color: '#f266a6',
  trains: 2,
  speed: 33,
  overhead: true,
  diagram: true,
  routes: [{ number: '48', outbound: 'Södertälje centrum', inbound: 'Gnesta' }],
  stations: [
    { name: 'Gnesta', map: [-0.384, 1.389], sl: 9540, riders: 800, architecture: 'tiles', exits: 'Gnesta centrum', halls: [{ end: 'outbound', from: -60, down: true, beside: 1 }], open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xe6d4c8, 0x9a3a2a, 247) },
    { name: 'Mölnbo', map: [-0.272, 1.4], sl: 9541, riders: 1000, gap: 1450, architecture: 'tiles', exits: 'Mölnbo', halls: [{ end: 'inbound', from: -60, down: true, beside: 1 }], open: true, theme: panels(0xe2e0d8, 0x6a5a48, 248) },
    { name: 'Järna', map: [-0.127, 1.299], sl: 9542, riders: 900, gap: 1800, architecture: 'tiles', exits: 'Järna centrum', halls: [{ end: 'outbound', from: 20, down: true, beside: 2 }], open: true, theme: panels(0xd8e6dc, 0x2a6a4a, 249) },
    { name: 'Södertälje syd', map: [-0.077, 1.125], sl: 9543, riders: 2500, gap: 1800, architecture: 'tiles', exits: 'Södertälje syd · Bussterminal', halls: [{ end: 'inbound', exits: 'Bussterminal' }], open: true, transfer: text.announcements.longDistanceTransfer, theme: panels(0xe4e4e2, 0x4a4a4e, 250) },
    { name: 'Södertälje hamn', shared: 'commuter', map: [-0.085, 1.072], gap: JUNCTION_RUN },
    { name: 'Södertälje centrum', shared: 'commuter', map: [-0.116, 1.029], gap: 750 },
  ],
};
