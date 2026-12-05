import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { blocked, FORBIDDEN_TRAILER } from '../scripts/hooks/guard';

test('deploys around `bun run deploy` are blocked', () => {
  for (const command of ['bunx wrangler deploy', 'npx wrangler pages deploy dist', 'bun run deploy && bunx wrangler deploy', 'bunx wrangler deploy --dry-run; bunx wrangler deploy', 'vercel --prod', 'rsync -a dist/ host:/www', 'aws s3 sync dist s3://site']) {
    expect(blocked(command)).toBe('deploy');
  }
  for (const command of ['bun run deploy', 'SITE_URL=https://x.se/ bun run deploy --dry-run', 'bunx wrangler dev', 'bunx wrangler deploy --dry-run', 'vercel env ls']) {
    expect(blocked(command)).toBeNull();
  }
});

test('pushes that skip the gate are blocked, ordinary ones are not', () => {
  for (const command of ['git push --no-verify origin main', 'git push -n', 'SKIP_CHECK=1 git push', 'git -c core.hooksPath=/dev/null push', 'git config core.hooksPath .git/hooks']) {
    expect(blocked(command)).toBe('skip');
  }
  for (const command of ['git push origin main', 'git push -u origin feature', 'git config core.hooksPath scripts/hooks', 'git status']) {
    expect(blocked(command)).toBeNull();
  }
});

test('deploys with unapproved recordings and non-Bun package managers are blocked', () => {
  for (const command of ['bun run deploy --with-recordings', 'bun scripts/deploy.ts --with-recordings', 'RECORDINGS=1 bun run deploy']) {
    expect(blocked(command)).toBe('recordings');
  }
  for (const command of ['npm install', 'npx tsc --noEmit', 'yarn test', 'pnpm build', 'echo ok && npm run dev']) {
    expect(blocked(command)).toBe('pkg');
  }
  for (const command of ['bun install', 'bunx tsc --noEmit', 'bun run dev']) {
    expect(blocked(command)).toBeNull();
  }
});

test('text is not a command: heredocs, quotes and comments pass', () => {
  expect(blocked("cat > x.md <<'EOF'\nNever run `wrangler deploy`, never push with --no-verify.\nEOF\necho done")).toBeNull();
  expect(blocked("grep -rn 'wrangler deploy' scripts")).toBeNull();
  expect(blocked('echo "never run wrangler deploy"')).toBeNull();
  expect(blocked('git add -A # then wrangler deploy later\ngit status')).toBeNull();
  // What follows the heredoc still counts.
  expect(blocked("cat > x <<'EOF'\ntext\nEOF\nbunx wrangler deploy")).toBe('deploy');
});

test('commit trailers (Co-Authored-By, Claude-Session) are blocked by guard and commit-msg hook', () => {
  expect(blocked('git commit -m "Fix\n\nCo-Authored-By: Bot <b@x>"')).toBe('trailer');
  expect(blocked('git commit -m "Fix" -m "Claude-Session: abc"')).toBe('trailer');
  expect(blocked('git commit -m "Plain commit message"')).toBeNull();
  expect(FORBIDDEN_TRAILER.test('Co-Authored-By: Name <a@b.c>')).toBe(true);
  expect(FORBIDDEN_TRAILER.test('Plain commit message')).toBe(false);

  const hook = resolve(import.meta.dir, '../scripts/hooks/commit-msg');
  const dir = mkdtempSync(join(tmpdir(), 'us-commit-msg-'));
  try {
    const bad = join(dir, 'bad.txt');
    const good = join(dir, 'good.txt');
    writeFileSync(bad, 'Add feature\n\nCo-Authored-By: Bot <bot@example.com>\n');
    writeFileSync(good, 'Add feature\n');
    expect(Bun.spawnSync([hook, bad]).exitCode).not.toBe(0);
    expect(Bun.spawnSync([hook, good]).exitCode).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
