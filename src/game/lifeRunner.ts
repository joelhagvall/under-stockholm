/**
 * Uniform lifecycle runner for world life, NPC and ambience subsystems so boot.ts does not maintain a wall of ad-hoc
 * per-frame calls or forget era/condition updates when new systems are added.
 */
export type LifePhase = 'life' | 'effects';

export interface LifeSystem<Ctx, Cond = unknown> {
  readonly name: string;
  readonly phase: LifePhase;
  /** Optional minimum seconds between updates (0 = every frame). */
  readonly interval?: number;
  /** Optional guard; skipped when it returns false. */
  active?(ctx: Ctx): boolean;
  update(ctx: Ctx, dt: number): void;
  onEra?(past: boolean): void;
  onConditions?(cond: Cond): void;
}

interface Entry<Ctx, Cond> {
  system: LifeSystem<Ctx, Cond>;
  accum: number;
}

export class LifeRunner<Ctx, Cond = unknown> {
  private readonly entries: Array<Entry<Ctx, Cond>> = [];

  add(system: LifeSystem<Ctx, Cond>): this {
    this.entries.push({ system, accum: 0 });
    return this;
  }

  get count(): number {
    return this.entries.length;
  }

  /** Steps every registered system in `phase`, respecting optional `active` guards and `interval` throttling. */
  step(phase: LifePhase, ctx: Ctx, dt: number): void {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const sys = e.system;
      if (sys.phase !== phase) continue;
      if (sys.active && !sys.active(ctx)) continue;
      const interval = sys.interval ?? 0;
      if (interval > 0) {
        e.accum += dt;
        if (e.accum < interval) continue;
        const stepDt = e.accum;
        e.accum = 0;
        sys.update(ctx, stepDt);
      } else {
        sys.update(ctx, dt);
      }
    }
  }

  /** Broadcasts an era switch (1975 vs present) to every system that listens for it. */
  setEra(past: boolean): void {
    for (let i = 0; i < this.entries.length; i++) this.entries[i].system.onEra?.(past);
  }

  /** Broadcasts updated crowd/weather/calendar conditions to every subscribing system. */
  setConditions(cond: Cond): void {
    for (let i = 0; i < this.entries.length; i++) this.entries[i].system.onConditions?.(cond);
  }
}
