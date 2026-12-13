import { BLUE_DETAILS } from './blue';
import { COMMUTER_DETAILS } from './commuter';
import { GREEN_DETAILS } from './green';
import { RED_DETAILS } from './red';
import { TRAM_DETAILS } from './tram';
import type { LineDef } from '../../line';
import type { DetailSite } from './types';

const BY_LINE: Record<LineDef['id'], Record<string, (site: DetailSite) => void>> = { blue: BLUE_DETAILS, red: RED_DETAILS, green: GREEN_DETAILS, commuter: COMMUTER_DETAILS, gnesta: {}, tram: TRAM_DETAILS };

/** Builds a station's own details, if its line has any for it. */
export function stationOwnDetails(lineId: LineDef['id'], site: DetailSite): void {
  BY_LINE[lineId]?.[site.def.name]?.(site);
}
