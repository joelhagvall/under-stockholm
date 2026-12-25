import { expect, test } from 'bun:test';
import { shardOf } from '../scripts/shard';

const ITEMS = Array.from({ length: 16 }, (_, i) => i);

test('however many shards there are, together they hold every item once', () => {
  for (let count = 1; count <= ITEMS.length; count++) {
    const shards = Array.from({ length: count }, (_, i) => shardOf(ITEMS, `${i + 1}/${count}`)!);
    for (const shard of shards) expect(shard.length).toBeGreaterThan(0);
    expect(shards.flat().sort((a, b) => a - b)).toEqual(ITEMS);
  }
});

test('a shard that names nothing is refused, never an empty pass', () => {
  for (const bad of ['0/8', '9/8', '1/0', '1/17', '1', '1/', '/8', '-1/8', '1.5/8', '', '1/8 ']) expect(shardOf(ITEMS, bad)).toBeNull();
});
