import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');

function docFiles(): string[] {
  const files = ['README.md', 'AGENTS.md'];
  for (const name of readdirSync(join(ROOT, 'docs'))) {
    if (name.endsWith('.md')) files.push(join('docs', name));
  }
  for (const rel of ['public/audio/README.md', 'public/audio/sfx/README.md']) {
    if (existsSync(join(ROOT, rel))) files.push(rel);
  }
  return files.sort();
}

function headingSlugs(markdown: string): Set<string> {
  const slugs = new Set<string>();
  for (const match of markdown.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const slug = match[1]
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-');
    slugs.add(slug);
  }
  return slugs;
}

test('repository markdown docs contain no em-dashes', () => {
  for (const file of docFiles()) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    expect(text, `${file} em-dash`).not.toContain('\u2014');
  }
});

test('relative markdown links and heading anchors resolve', () => {
  for (const file of docFiles()) {
    const absFile = join(ROOT, file);
    const text = readFileSync(absFile, 'utf8');
    for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const raw = match[1].trim();
      if (/^(?:https?:|mailto:)/.test(raw)) continue;
      const [target, anchor] = raw.split('#');
      const targetPath = target ? resolve(dirname(absFile), target) : absFile;
      expect(existsSync(targetPath), `${file} -> ${raw}`).toBe(true);
      if (anchor) {
        const targetText = readFileSync(targetPath, 'utf8');
        expect(
          headingSlugs(targetText).has(anchor),
          `${file} -> ${raw} (missing #${anchor} in ${relative(ROOT, targetPath)})`,
        ).toBe(true);
      }
    }
  }
});
