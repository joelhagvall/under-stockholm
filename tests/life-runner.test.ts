import { expect, test } from 'bun:test';
import { LifeRunner } from '../src/game/lifeRunner';

test('LifeRunner runs systems by phase, respects active guards and interval throttling, and broadcasts era/conditions', () => {
  const log: string[] = [];
  const runner = new LifeRunner<{ enabled: boolean }, { busy: number }>();
  runner
    .add({
      name: 'always',
      phase: 'life',
      update(_ctx, dt) { log.push(`always:${dt.toFixed(2)}`); },
      onEra(past) { log.push(`era:${past}`); },
      onConditions(c) { log.push(`cond:${c.busy}`); },
    })
    .add({
      name: 'guarded',
      phase: 'life',
      active: (ctx) => ctx.enabled,
      update() { log.push('guarded'); },
    })
    .add({
      name: 'throttled',
      phase: 'effects',
      interval: 0.5,
      update(_ctx, dt) { log.push(`throttled:${dt.toFixed(2)}`); },
    });

  expect(runner.count).toBe(3);
  runner.step('life', { enabled: false }, 0.25);
  expect(log).toEqual(['always:0.25']);

  runner.step('life', { enabled: true }, 0.25);
  expect(log).toEqual(['always:0.25', 'always:0.25', 'guarded']);

  // Interval accumulates across frames before firing.
  runner.step('effects', { enabled: true }, 0.2);
  expect(log.at(-1)).toBe('guarded');
  runner.step('effects', { enabled: true }, 0.35);
  expect(log.at(-1)).toBe('throttled:0.55');

  runner.setEra(true);
  runner.setConditions({ busy: 0.8 });
  expect(log.slice(-2)).toEqual(['era:true', 'cond:0.8']);
});
