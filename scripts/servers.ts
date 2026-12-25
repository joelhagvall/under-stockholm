// The servers the gates start for themselves (scripts/check.ts, scripts/audits.ts), on free ports.
import { join } from 'node:path';

const root = join(import.meta.dir, '..');

/** A port nothing listens on. */
export function freePort(): number {
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const port = probe.port!;
  probe.stop(true);
  return port;
}

/** Starts a server and waits until it answers. Returns how to stop it. */
export async function serve(label: string, cmd: string[], url: string, env: Record<string, string> = {}): Promise<() => void> {
  const proc = Bun.spawn(cmd, { cwd: root, env: { ...process.env, ...env }, stdout: 'ignore', stderr: 'inherit' });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(url)).ok) return () => proc.kill();
    } catch { /* Not up yet. */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  proc.kill();
  throw new Error(`${label} did not come up at ${url}`);
}
