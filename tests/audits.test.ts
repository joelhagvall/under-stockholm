import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGES, scored } from '../scripts/audits';
import { shardOf } from '../scripts/shard';

test('the Web workflow runs every shard it divides the pages into', () => {
  const workflow = readFileSync(join(import.meta.dir, '../.github/workflows/web.yml'), 'utf8');
  const shards = JSON.parse(/shard: (\[[\d, ]+\])/.exec(workflow)![1]) as number[];
  expect(shards.flatMap((i) => shardOf(PAGES, `${i}/${shards.length}`)!).sort()).toEqual([...PAGES].sort());
  expect(workflow).toContain('--shard ${{ matrix.shard }}/${{ strategy.job-total }}');
});

test('a performance score under the floor is measured once more, and fails only when it misses twice', async () => {
  const par = { performance: 100, accessibility: 100, seo: 100, 'best-practices': 100 };
  const slow = { ...par, performance: 99 };
  const runs = async (...results: Array<typeof par | null>) => {
    let n = 0;
    const scores = await scored(async () => results[n++] ?? null);
    return { performance: scores?.performance, accessibility: scores?.accessibility, n };
  };
  expect(await runs(par)).toEqual({ performance: 100, accessibility: 100, n: 1 });
  expect(await runs(slow, par)).toEqual({ performance: 100, accessibility: 100, n: 2 });
  expect(await runs(slow, { ...par, performance: 98 }, par)).toEqual({ performance: 99, accessibility: 100, n: 2 });
  // A second measurement that never gets a score clears nothing.
  expect(await runs(slow)).toEqual({ performance: 99, accessibility: 100, n: 5 });
  expect(await runs(slow, null, par)).toEqual({ performance: 100, accessibility: 100, n: 3 });
  // Only performance hangs on the machine: a miss in accessibility stands, whatever the second run says.
  expect(await runs({ ...par, accessibility: 95 }, par)).toEqual({ performance: 100, accessibility: 95, n: 1 });
  expect(await runs({ ...slow, accessibility: 95 }, par)).toEqual({ performance: 100, accessibility: 95, n: 2 });
  expect(await runs(null, par)).toEqual({ performance: 100, accessibility: 100, n: 2 });
  expect(await runs(null, null, null, par)).toEqual({ performance: 100, accessibility: 100, n: 4 });
  // Lighthouse that never runs is no pass, and does not go on for ever.
  expect(await runs(null, null, null, null, par)).toEqual({ performance: undefined, accessibility: undefined, n: 4 });
});
