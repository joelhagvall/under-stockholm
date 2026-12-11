import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildShape } from '../scripts/tested';

function withDir(run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'us-shape-'));
  try { run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('the configuration Vite reads besides the code is part of the shape', () => {
  withDir((dir) => {
    const bare = buildShape({}, dir);
    expect(bare).toContain('config=none');
    writeFileSync(join(dir, '.env.local'), 'VITE_GHOSTS_URL=wss://relay.example/ghosts\n');
    const relay = buildShape({}, dir);
    expect(relay).not.toBe(bare);
    writeFileSync(join(dir, '.env.local'), 'VITE_GHOSTS_URL=off\n');
    expect(buildShape({}, dir)).not.toBe(relay);
    rmSync(join(dir, '.env.local'));
    expect(buildShape({}, dir)).toBe(bare);
    // A VITE_ variable in the shell counts as well; other variables do not.
    expect(buildShape({ VITE_GHOSTS_URL: 'off' }, dir)).not.toBe(bare);
    expect(buildShape({ HOME: '/elsewhere' }, dir)).toBe(bare);
  });
});

test('a production variable referencing the shell changes the shape when its resolved value changes', () => {
  withDir((dir) => {
    writeFileSync(join(dir, '.env.production'), 'VITE_GHOSTS_URL=${US_TEST_RELAY}\n');
    const env = { US_TEST_RELAY: 'wss://first.example/ghosts' };
    const first = buildShape(env, dir);
    expect(buildShape({ ...env, US_TEST_RELAY: 'wss://second.example/ghosts' }, dir)).not.toBe(first);
    expect(buildShape({ ...env, US_TEST_UNUSED: 'changed' }, dir)).toBe(first);
  });
});

test('a VITE_ shell override wins over a variable reference in the production file', () => {
  withDir((dir) => {
    writeFileSync(join(dir, '.env.production'), 'VITE_GHOSTS_URL=${US_TEST_RELAY}\n');
    const env = { US_TEST_RELAY: 'wss://first.example/ghosts', VITE_GHOSTS_URL: 'off' };
    const first = buildShape(env, dir);
    expect(buildShape({ ...env, US_TEST_RELAY: 'wss://second.example/ghosts' }, dir)).toBe(first);
    expect(buildShape({ ...env, VITE_GHOSTS_URL: 'wss://override.example/ghosts' }, dir)).not.toBe(first);
  });
});
