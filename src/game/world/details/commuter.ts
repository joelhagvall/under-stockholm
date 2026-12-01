import { CylinderGeometry, Matrix4 } from 'three';
import { rgb } from '../../gfx/color';
import { PLATFORM_HALF_L, PLATFORM_HALF_W, PLATFORM_Y, X60 } from '../../layout';
import type { Detail, DetailSite } from './types';

/** The glass walls along Citybanan's platform edges: their height, how far in from the edge, and the opening at each door. */
const SCREEN = { top: PLATFORM_Y + 2.4, inset: 0.35, opening: 1.05, pitch: 1.6 };

/**
 * Citybanan's platforms are walled off from the tracks by glass, with a door wherever a train's door stops. Here the
 * glass is left clear and its steel frames drawn: posts, a rail at the foot and a deep header with the door numbers'
 * band, and an opening at each of the X60's doors. The walls stop whoever walks into them.
 */
function platformScreens(site: DetailSite, frame: number, header: number): void {
  const { s, physics, cx } = site;
  const steel = rgb(frame);
  const band = rgb(header);
  const doors = [...X60.doors].sort((a, b) => a - b).map((d) => cx + d);
  const x0 = cx - PLATFORM_HALF_L + 1;
  const x1 = cx + PLATFORM_HALF_L - 1;
  // The stretches of wall between the openings.
  const walls: Array<[number, number]> = [];
  let from = x0;
  for (const d of doors) {
    walls.push([from, d - SCREEN.opening]);
    from = d + SCREEN.opening;
  }
  walls.push([from, x1]);
  for (const zi of site.islands) {
    for (const side of [-1, 1] as const) {
      const z = zi + side * (PLATFORM_HALF_W - SCREEN.inset);
      const zA = z - 0.04;
      const zB = z + 0.04;
      for (const [a, b] of walls) {
        if (b - a < 0.2) continue;
        // The foot rail and the header over the glass.
        s.lit.box({ x: a, y: PLATFORM_Y, z: zA }, { x: b, y: PLATFORM_Y + 0.08, z: zB }, steel);
        s.lit.box({ x: a, y: SCREEN.top - 0.32, z: zA - 0.02 }, { x: b, y: SCREEN.top, z: zB + 0.02 }, band);
        // Posts between the panes, and the edges of each opening.
        const panes = Math.max(1, Math.round((b - a) / SCREEN.pitch));
        for (let k = 0; k <= panes; k++) {
          const x = a + ((b - a) * k) / panes;
          s.lit.box({ x: x - 0.04, y: PLATFORM_Y, z: zA }, { x: x + 0.04, y: SCREEN.top, z: zB }, steel);
        }
        physics.box({ x: a, y: PLATFORM_Y, z: zA - 0.02 }, { x: b, y: SCREEN.top, z: zB + 0.02 });
      }
      // Over each opening the header runs on, with a green lamp that lights while the doors stand open.
      for (const d of doors) {
        s.lit.box({ x: d - SCREEN.opening, y: SCREEN.top - 0.32, z: zA - 0.02 }, { x: d + SCREEN.opening, y: SCREEN.top, z: zB + 0.02 }, band);
        s.unlit.box({ x: d - 0.08, y: SCREEN.top - 0.22, z: z - side * 0.07 }, { x: d + 0.08, y: SCREEN.top - 0.12, z: z - side * 0.05 }, rgb(0x5adb7a));
      }
    }
    site.claim(cx, 0);
  }
}

/** Stockholm City: dark bronze frames and a black header band. */
const stockholmCity: Detail = (site) => platformScreens(site, 0x5a4a3a, 0x1c1c1e);

/** Stockholm Odenplan: brushed steel frames and a grey header band. */
const stockholmOdenplan: Detail = (site) => platformScreens(site, 0x9a9ea2, 0x4a4e52);

/** Arlanda C: round lights set in the dark ceiling in rows, and dark round columns. */
const arlandaC: Detail = (site) => {
  const { s, cx } = site;
  const disc = new CylinderGeometry(0.55, 0.55, 0.04, 24);
  for (let x = -PLATFORM_HALF_L + 4; x <= PLATFORM_HALF_L - 4; x += 6) {
    for (const z of [-2.6, 2.6]) {
      s.unlit.geometry(disc, new Matrix4().setPosition(cx + x, 5.05, z), rgb(0xfff4dc));
      s.light(cx + x, 4.8, z, rgb(0xffefd4), 0.55, 9);
    }
  }
  disc.dispose();
};

export const COMMUTER_DETAILS: Record<string, Detail> = {
  'Stockholm City': stockholmCity,
  'Stockholm Odenplan': stockholmOdenplan,
  'Arlanda C': arlandaC,
};
