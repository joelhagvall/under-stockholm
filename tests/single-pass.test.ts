import { expect, test } from 'bun:test';
import { Glob } from 'bun';

/**
 * three.js draws a see-through double-sided material twice, back faces then front, and switches its shader each time
 * (two program lookups per material every frame, which a phone feels). The game's glass, flaps, signs and lit windows
 * are thin: there is no back to sort against the front, so they are drawn once (`forceSinglePass`). Only a closed body
 * that fades as a whole keeps the two passes.
 */
const TWO_PASSES = new Set(['src/game/train.ts: Silverpilen\'s body, a closed shape that fades']);

test('see-through double-sided materials are drawn in one pass', async () => {
  const missing: string[] = [];
  let scanned = 0;
  let checkedMaterials = 0;
  for await (const file of new Glob('src/game/**/*.ts').scan('.')) {
    scanned++;
    const lines = (await Bun.file(file).text()).split('\n');
    lines.forEach((line, i) => {
      if (!/transparent: true/.test(line) || !/side: DoubleSide/.test(line)) return;
      checkedMaterials++;
      if (/forceSinglePass: true/.test(line)) return;
      const known = [...TWO_PASSES].some((k) => k.startsWith(`${file}:`)) && /MeshLambertMaterial/.test(line);
      if (!known) missing.push(`${file}:${i + 1}`);
    });
  }
  expect(scanned).toBeGreaterThan(0);
  expect(checkedMaterials).toBeGreaterThan(0);
  expect(missing).toEqual([]);
});
