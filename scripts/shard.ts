// CI splits slow checks over several runners: each takes one shard, written `2/8`, of the same list.

/** The items of one shard. Null when `shard` names none, so a wrong number can never pass by checking nothing. */
export function shardOf<T>(items: readonly T[], shard: string): T[] | null {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(shard);
  if (!match) return null;
  const index = Number(match[1]), count = Number(match[2]);
  if (index > count || count > items.length) return null;
  return items.filter((_, i) => i % count === index - 1);
}
