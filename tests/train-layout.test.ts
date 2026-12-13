import { describe, expect, test } from 'bun:test';
import { A32, A35, A35_SINGLE, C20, C30, CAB_DEPTH, CABIN_DESIGN, DOOR_HALF_W, PLATFORM_HALF_L, SEAT_LAYOUT, TRAM_GAUGE, TRAIN_HALF_L, TRAIN_JOINT_HALF_W, TRAIN_NOSE, X1, X60, type Stock } from '../src/game/layout';
import { MeshBuilder } from '../src/game/gfx/builder';
import { rgb } from '../src/game/gfx/color';
import { aisleCenter, bodyPanels, cabinSeatLayout, clearAislePoint, DEST_CANVAS, flexAreas, frontOf, hasDisplays, jointHalfW, seatBays, seatStyle, stockOf, unitAisle, wallSegments, X1_CARD, X1_FACE, X1_LAMP, X1_NUMBER, X1_SCREEN, X1_STRIPES, type SeatStyle } from '../src/game/trainModel';
import { X60_BAND, X60_DEST, X60_LAMP, X60_NOSE_START, x60CabFrom, x60CabSide, x60FrontX, x60Inside, x60Nose } from '../src/game/x60Front';

const STOCKS: Array<[SeatStyle, Stock]> = [['c20', C20], ['c30', C30], ['x1', X1], ['a35', A35], ['a35s', A35_SINGLE], ['a32', A32]];

for (const [style, stock] of STOCKS) {
  describe(`${stock.id} boarding clearances`, () => {
    test('all door apertures remain clear of fixed walls and seat bays', () => {
      for (const door of stock.doors) {
        for (const [a, b] of [...wallSegments(stock), ...seatBays(style).map((bay) => [bay.a, bay.b])]) {
          const overlap = Math.min(b, door + DOOR_HALF_W) - Math.max(a, door - DOOR_HALF_W);
          expect(overlap).toBeLessThanOrEqual(0.000001);
        }
      }
    });

    test('gangways and cabs do not overlap door openings or seats', () => {
      for (const joint of stock.articulations) {
        for (const door of stock.doors) expect(Math.abs(joint - door)).toBeGreaterThan(DOOR_HALF_W + 0.35);
        for (const { a, b } of seatBays(style)) expect(joint < a || joint > b).toBe(true);
      }
      for (const coupling of stock.couplings) {
        for (const door of stock.doors) expect(Math.abs(coupling - door)).toBeGreaterThan(CAB_DEPTH + DOOR_HALF_W + 0.1);
        for (const { a, b } of seatBays(style)) expect(b < coupling - CAB_DEPTH || a > coupling + CAB_DEPTH).toBe(true);
      }
    });

    test('the aisle between the seats is wide enough to walk, off the middle or not', () => {
      // The player is a capsule of radius 0.3 with Rapier's 0.02 controller offset (`player.ts`): 0.64 m across, plus
      // breathing room so walking down the car does not snag on seat corners.
      const bays = seatBays(style);
      const center = aisleCenter(style);
      let across = 0;
      for (const p of bays) for (const q of bays) {
        if (p.side !== 1 || q.side !== -1 || Math.min(p.b, q.b) <= Math.max(p.a, q.a)) continue;
        across++;
        expect(p.z + q.z).toBeGreaterThanOrEqual(0.68);
      }
      expect(across).toBeGreaterThan(0);
      // Standing or rising from a seat at `aisleCenter(style)` clears every seat collider plus the 0.02 controller offset.
      for (const bay of bays) {
        if (bay.side > 0) expect(center + 0.32).toBeLessThanOrEqual(bay.z);
        else expect(center - 0.32).toBeGreaterThanOrEqual(-bay.z);
      }
    });

    test('every section has usable seating and every doorway stops beside the platform', () => {
      expect(new Set(stock.doors).size).toBe({ c20: 21, c30: 24, x60: 12, x1: 18, a35: 6, a35s: 3, a32: 6 }[stock.id]);
      for (const section of stock.sections) {
        expect(seatBays(style).some(({ a, b }) => a >= section.center - section.halfLength && b <= section.center + section.halfLength && b > a)).toBe(true);
      }
      const platformHalf = stock.railY > 0 ? TRAM_GAUGE.halfL : PLATFORM_HALF_L;
      for (const door of stock.doors) expect(Math.abs(door) + DOOR_HALF_W).toBeLessThan(platformHalf);
      expect(stock.halfLength + 0.8).toBeLessThan(platformHalf);
    });

    test('there is no way through where units are coupled, only along a unit', () => {
      for (const coupling of stock.couplings) {
        const before = unitAisle(stock, coupling - CAB_DEPTH - 1);
        const after = unitAisle(stock, coupling + CAB_DEPTH + 1);
        expect(before.b).toBeCloseTo(coupling - CAB_DEPTH);
        expect(after.a).toBeCloseTo(coupling + CAB_DEPTH);
      }
      // Every door opens onto some unit's aisle.
      for (const door of stock.doors) {
        const { a, b } = unitAisle(stock, door);
        expect(door - DOOR_HALF_W).toBeGreaterThan(a);
        expect(door + DOOR_HALF_W).toBeLessThan(b);
      }
    });
  });

  test(`${stock.id} exterior panels leave the gangways and cab ends clear and never overlap each other`, () => {
    const panels = bodyPanels(stock).sort((a, b) => a.a - b.a);
    for (let i = 0; i < panels.length; i++) {
      const panel = panels[i];
      expect(panel.b).toBeGreaterThan(panel.a);
      if (i) expect(panel.a).toBeGreaterThanOrEqual(panels[i - 1].b);
      for (const joint of [...stock.articulations, ...stock.couplings]) {
        const hw = jointHalfW(stock, joint);
        const overlap = Math.min(panel.b, joint + hw) - Math.max(panel.a, joint - hw);
        expect(overlap).toBeLessThanOrEqual(0.000001);
      }
      for (const door of stock.doors) {
        expect(Math.min(panel.b, door + DOOR_HALF_W) - Math.max(panel.a, door - DOOR_HALF_W)).toBeLessThanOrEqual(0.000001);
      }
    }
  });

  // The X1 has the old stock's groups of four all along, not today's side seats and flex areas.
  const isTram = stock.railY > 0;
  if (stock.id !== 'x1') describe(`the ${stock.id} seating`, () => {
    const seats = cabinSeatLayout(style);
    /** Stretches of floor between two doors of one section. */
    const between = stock.sections.flatMap((section) => section.doors.slice(1).map((d, i) => [section.doors[i], d] as const));

    if (!isTram) test('between two doors a row of side seats on one wall and groups of four on the other, the walls taking turns', () => {
      for (const s of seats) {
        if (s.kind === 'side') {
          expect(s.fx).toBe(0);
          expect(s.fz).toBe(-Math.sign(s.z));
        } else {
          expect(Math.abs(s.fx)).toBe(1);
          expect(s.fz).toBe(0);
        }
      }
      const rowWalls = new Set<number>();
      for (const [d0, d1] of between) {
        const inside = seats.filter((s) => s.x > d0 && s.x < d1);
        const row = inside.filter((s) => s.kind === 'side');
        const groups = inside.filter((s) => s.kind === 'facing');
        expect(new Set(row.map((s) => Math.sign(s.z))).size).toBe(1);
        expect(new Set(groups.map((s) => Math.sign(s.z))).size).toBe(1);
        expect(Math.sign(row[0].z)).toBe(-Math.sign(groups[0].z));
        expect(row.length).toBeGreaterThanOrEqual(4);
        expect(row.length).toBeLessThanOrEqual(SEAT_LAYOUT.sideRow);
        expect(groups.length % 4).toBe(0);
        expect(groups.filter((s) => s.fx > 0).length).toBe(groups.length / 2);
        rowWalls.add(Math.sign(row[0].z));
      }
      expect(rowWalls.size).toBe(2);
    });

    if (!isTram) test('every row of side seats has one yellow priority seat, the one by a door', () => {
      const rows = new Map<string, typeof seats>();
      for (const s of seats.filter((s) => s.kind === 'side')) {
        const bay = seatBays(style).find((b) => s.x > b.a && s.x < b.b && Math.sign(s.z) === b.side)!;
        const key = `${bay.a}:${bay.side}`;
        rows.set(key, [...(rows.get(key) ?? []), s]);
      }
      expect(rows.size).toBeGreaterThan(10);
      for (const row of rows.values()) {
        const priority = row.filter((s) => s.priority);
        expect(priority.length).toBe(1);
        const nearest = Math.min(...stock.doors.map((d) => Math.abs(d - priority[0].x)));
        expect(nearest).toBeLessThan(SEAT_LAYOUT.column + SEAT_LAYOUT.sidePitch * 1.5);
      }
    });

    test('every gangway has a flex area beside it, and by every cab a row of seats along each wall', () => {
      if (stock.id !== 'a32') {
        for (const joint of stock.articulations) {
          expect(flexAreas(style).some(({ a, b }) => Math.min(Math.abs(a - joint), Math.abs(b - joint)) < 0.6)).toBe(true);
        }
      }
      for (const { a, b } of flexAreas(style)) expect(b - a).toBeGreaterThanOrEqual(SEAT_LAYOUT.flexMin);
      // The cabs at the train's ends and both sides of every coupling.
      const cabs = [-(stock.halfLength - CAB_DEPTH), stock.halfLength - CAB_DEPTH, ...stock.couplings.flatMap((c) => [c - CAB_DEPTH, c + CAB_DEPTH])];
      for (const cab of cabs) {
        const byCab = seats.filter((s) => Math.abs(s.x - cab) < 3);
        for (const wall of [-1, 1]) expect(byCab.filter((s) => Math.sign(s.z) === wall).length).toBeGreaterThanOrEqual(2);
      }
    });

    test('seats never overlap each other, a flex area or a door column', () => {
      const footprint = (s: (typeof seats)[number]) => {
        const along = s.kind === 'facing' ? CABIN_DESIGN.cushionDepth : CABIN_DESIGN.sideWidth;
        return [s.x - along / 2, s.x + along / 2] as const;
      };
      for (const s of seats) {
        const [a, b] = footprint(s);
        for (const o of seats) {
          if (o === s || Math.sign(o.z) !== Math.sign(s.z)) continue;
          const [oa, ob] = footprint(o);
          const across = Math.abs(o.z - s.z) < 0.3;
          if (across) expect(Math.min(b, ob) - Math.max(a, oa)).toBeLessThanOrEqual(1e-6);
        }
        for (const f of flexAreas(style)) if (f.side === Math.sign(s.z)) expect(Math.min(b, f.b) - Math.max(a, f.a)).toBeLessThanOrEqual(1e-6);
        if (s.kind !== 'facing') for (const d of stock.doors) expect(Math.abs(s.x - d)).toBeGreaterThanOrEqual(SEAT_LAYOUT.column);
      }
    });
  });
}

test('the older stock keeps its groups of four all along, with no side seats or flex areas', () => {
  for (const [style, modern, stock] of [['classic', 'c20', C20], ['classic30', 'c30', C30]] as const) {
    const seats = cabinSeatLayout(style);
    // The renovated C20 gave up seats for standing room; the C30, with its wide gangways, has fewer than the old cars would.
    if (stock === C20) expect(seats.length).toBeGreaterThan(cabinSeatLayout(modern).length);
    else expect(seats.length).toBeGreaterThan(100);
    for (const s of seats) {
      expect(s.kind).toBe('facing');
      expect(s.priority).toBe(false);
    }
    expect(flexAreas(style)).toHaveLength(0);
    // Both walls between every pair of doors have seats.
    for (const section of stock.sections) {
      for (let i = 1; i < section.doors.length; i++) {
        for (const wall of [-1, 1]) {
          expect(seats.some((s) => s.x > section.doors[i - 1] && s.x < section.doors[i] && Math.sign(s.z) === wall)).toBe(true);
        }
      }
    }
    for (const door of stock.doors) {
      for (const { a, b } of seatBays(style)) expect(Math.min(b, door + DOOR_HALF_W) - Math.max(a, door - DOOR_HALF_W)).toBeLessThanOrEqual(1e-6);
    }
  }
});

describe('the X60 front', () => {
  const TIP = TRAIN_HALF_L + TRAIN_NOSE;

  test('the tip stays where every train stops, and the front stands nearly upright', () => {
    expect(x60FrontX(0, 1.4)).toBeCloseTo(TIP, 6);
    // Nearly upright, as SL's units: the windscreen leans back only a little, and the roof rounds over into it.
    expect(x60FrontX(0, 2.4)).toBeGreaterThan(TIP - 0.15);
    expect(x60FrontX(0, 3.45)).toBeGreaterThan(TIP - 0.6);
    expect(x60FrontX(0, 3.75)).toBeLessThan(TIP - 0.8);
    // Going up the centre line, the front never comes forward again.
    for (let y = 0.6; y < 3.7; y += 0.05) expect(x60FrontX(0, y + 0.05)).toBeLessThanOrEqual(x60FrontX(0, y) + 1e-6);
    for (let z = 0; z < 1.5; z += 0.05) expect(x60FrontX(z, 2.5)).toBeLessThanOrEqual(TIP);
    expect(X60_NOSE_START).toBeLessThan(TRAIN_HALF_L);
  });

  test('the lamps sit flush on the nose, and the destination behind the windscreen', () => {
    expect(X60_LAMP.topX).toBeGreaterThan(x60FrontX(0, X60_LAMP.topY));
    expect(X60_LAMP.topX - x60FrontX(0, X60_LAMP.topY)).toBeLessThan(0.05);
    expect(X60_LAMP.topTilt).toBeGreaterThan(0.5);
    // Upper edge of the tilted top lamp stays within the curved brow rather than sticking out above the roof.
    const topEdgeX = X60_LAMP.topX - Math.sin(X60_LAMP.topTilt) * 0.078;
    const topEdgeY = X60_LAMP.topY + Math.cos(X60_LAMP.topTilt) * 0.078;
    expect(topEdgeY - x60Inside(topEdgeX).top(0)).toBeLessThan(0.03);
    expect(x60FrontX(X60_LAMP.z, X60_LAMP.y)).toBeCloseTo(TIP, 6);
    for (const z of [-X60_DEST.width / 2, 0, X60_DEST.width / 2]) {
      for (const y of [X60_DEST.y - 0.1, X60_DEST.y + 0.1]) expect(X60_DEST.x).toBeLessThan(x60FrontX(z, y));
    }
    expect(x60Inside(X60_DEST.x).top(X60_DEST.width / 2)).toBeGreaterThan(X60_DEST.y + 0.05);
  });

  test('both ends keep outward winding aligned with their normals and hug the blue band to the shell', () => {
    const cab = x60CabFrom(Math.max(...X60.doors), 1.9);
    const colors = { body: rgb(0xd7dbde), skirt: rgb(0x3a3f45), mask: rgb(0x0b0d10), band: [rgb(0x2a6cc0), rgb(0x8cc4ee)] as const, glass: rgb(0xd7dbde) };
    // Pale line runs below the broad blue band along the side so it wraps continuously outside the front shield.
    expect(X60_BAND.pale[1]).toBeLessThan(X60_BAND.broad[0]);
    for (const end of [1, -1] as const) {
      const ext = new MeshBuilder(), glass = new MeshBuilder();
      x60Nose(ext, glass, end, cab.band, colors);
      for (const side of [-1, 1] as const) x60CabSide(ext, end, side, cab, colors);
      const geo = ext.build();
      const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color;
      for (let i = 0; i < pos.count; i += 3) {
        const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
        const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
        const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const gx = aby * acz - abz * acy, gy = abz * acx - abx * acz, gz = abx * acy - aby * acx;
        const nx = nor.getX(i) + nor.getX(i + 1) + nor.getX(i + 2);
        const ny = nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2);
        const nz = nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2);
        expect(gx * nx + gy * ny + gz * nz, `end ${end} triangle ${i / 3} winding`).toBeGreaterThanOrEqual(0);
        // Every blue/pale band vertex over the nose hugs the shell surface without floating off the shoulder.
        if (col.getZ(i) > 0.7 && col.getX(i) < 0.6) {
          for (const k of [i, i + 1, i + 2]) {
            const vx = Math.abs(pos.getX(k)), vy = pos.getY(k), vz = Math.abs(pos.getZ(k));
            if (vx < X60_NOSE_START) continue;
            const ins = x60Inside(vx);
            const dFront = Math.abs(vx - x60FrontX(vz, vy));
            const dSide = vy <= ins.ys ? Math.abs(vz - ins.hw) : Math.hypot(Math.max(0, vz - ins.hw), Math.max(0, vy - ins.top(Math.min(vz, ins.hw))));
            expect(Math.min(dFront, dSide)).toBeLessThan(0.035);
          }
        }
      }
      geo.dispose();
    }
  });
});

describe('the time machine\'s X1 on the commuter lines', () => {
  test('runs as three two-car units with three doors a side in each car, cab to cab between units', () => {
    expect(stockOf('x1')).toBe(X1);
    expect(stockOf('x60')).toBe(X60);
    expect(seatStyle('x1')).toBe('x1');
    expect(X1.units.length).toBe(3);
    expect(X1.sections.length).toBe(6);
    for (const section of X1.sections) expect(section.doors.length).toBe(3);
    expect(X1.couplings.length).toBe(2);
    // A gangway between the A and the B car of each unit, none between units.
    expect(X1.articulations).toEqual(X1.units);
    // The cars meet end to end and fill the train exactly.
    const ends = X1.sections.flatMap((s) => [s.center - s.halfLength, s.center + s.halfLength]).sort((a, b) => a - b);
    expect(ends[0]).toBeCloseTo(-TRAIN_HALF_L, 6);
    expect(ends[ends.length - 1]).toBeCloseTo(TRAIN_HALF_L, 6);
    expect(frontOf('x1')).toBe('x1');
    expect(frontOf('x60')).toBe('x60');
  });

  test('has no dot-matrix displays inside, as in 1975', () => {
    expect(hasDisplays('x1')).toBe(false);
    expect(hasDisplays('x60')).toBe(true);
  });

  test('its windscreens, number and lamps fit its flat front without overlapping', () => {
    // Each windscreen's outer top corner clear inside the front's rounded corner.
    const corner = Math.hypot(X1_SCREEN.z - (X1_FACE.halfW - X1_FACE.r), Math.max(0, X1_SCREEN.y1 - (X1_FACE.top - X1_FACE.r)));
    expect(corner).toBeLessThan(X1_FACE.r - 0.08);
    expect(X1_SCREEN.z).toBeLessThan(X1_FACE.halfW - 0.1);
    expect(X1_SCREEN.y1).toBeLessThan(X1_LAMP.markerY - 0.11);
    // As on 3084: the broad white line clear under the windscreens, the headlamps under it, the numbers under them.
    expect(X1_STRIPES.low[1]).toBeLessThan(X1_SCREEN.y0 - 0.2);
    expect(X1_STRIPES.high[0]).toBeGreaterThan(X1_SCREEN.y1);
    expect(X1_LAMP.y + 0.12).toBeLessThan(X1_STRIPES.low[0]);
    expect(X1_NUMBER.y + X1_NUMBER.height / 2).toBeLessThan(X1_LAMP.y - 0.12);
    // Above the buffer beam and its coupler plate, and within the face either side of that plate.
    expect(X1_NUMBER.y - X1_NUMBER.height / 2).toBeGreaterThan(1.06);
    expect(X1_NUMBER.z - X1_NUMBER.width / 2).toBeGreaterThan(0.24);
    expect(X1_NUMBER.z + X1_NUMBER.width / 2).toBeLessThan(X1_FACE.halfW - 0.1);
    // The destination card fits its windscreen, clear of the wiper parked upright by the pillar.
    expect(X1_CARD.z + X1_CARD.width / 2).toBeLessThan(X1_SCREEN.z - 0.045);
    expect(X1_CARD.z - X1_CARD.width / 2).toBeGreaterThan(X1_SCREEN.pillar + 0.08 + 0.05);
    expect(X1_CARD.y - X1_CARD.height / 2).toBeGreaterThan(X1_SCREEN.y0 + 0.045);
    // Shaped near the shared destination canvas, so its print is not squeezed thin.
    const squeeze = X1_CARD.width / X1_CARD.height / (DEST_CANVAS.width / DEST_CANVAS.height);
    expect(squeeze).toBeGreaterThan(0.8);
    expect(squeeze).toBeLessThan(1.2);
  });

  test('nudges a rider clear of coupled cabs and the 3-seat sofa when switching from X60 to X1', () => {
    for (const c of X1.couplings) {
      const safe = clearAislePoint(X1, 'x1', c, 0.25);
      expect(Math.abs(safe.x - c)).toBeGreaterThanOrEqual(CAB_DEPTH + 0.45);
      for (const bay of seatBays('x1')) {
        if (bay.side > 0) expect(safe.z + 0.3).toBeLessThanOrEqual(bay.z + 1e-6);
        else expect(safe.z - 0.3).toBeGreaterThanOrEqual(-bay.z - 1e-6);
      }
    }
  });
});
