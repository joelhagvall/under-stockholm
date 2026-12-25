import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGES } from '../scripts/audits';
import { shardOf } from '../scripts/shard';

test('the Web workflow runs every shard it divides the pages into', () => {
  const workflow = readFileSync(join(import.meta.dir, '../.github/workflows/web.yml'), 'utf8');
  const shards = JSON.parse(/shard: (\[[\d, ]+\])/.exec(workflow)![1]) as number[];
  expect(shards.flatMap((i) => shardOf(PAGES, `${i}/${shards.length}`)!).sort()).toEqual([...PAGES].sort());
  expect(workflow).toContain('--shard ${{ matrix.shard }}/${{ strategy.job-total }}');
});
