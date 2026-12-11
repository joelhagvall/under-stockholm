import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import { ICONS } from './scripts/icon.ts';
import { gitLastMod, seoFiles } from './scripts/seo.ts';
import { securityHeaders } from './server/headers.ts';

// Set by scripts/dev.ts, which starts the relay on a free port.
const relay = process.env.RELAY_PORT && `http://localhost:${process.env.RELAY_PORT}`;

/** The code's Git version, shared by every report from this build; local edits are marked as dirty. */
const BUILD = execFileSync('git', ['describe', '--always', '--dirty', '--abbrev=12'], { cwd: import.meta.dirname, encoding: 'utf8' }).trim();

/** Always strips unapproved local Utrop clips from dist/audio/, leaving only free SFX in audio/sfx/. */
function stripUnapprovedAudio(): Plugin {
  let out = '';
  return {
    name: 'under-stockholm-strip-audio',
    apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir, 'audio'); },
    closeBundle() {
      if (!existsSync(out)) return;
      for (const name of readdirSync(out)) if (name !== 'sfx') rmSync(join(out, name), { recursive: true, force: true });
    },
  };
}

/**
 * The source maps, built so a player's stack on /errors can be read back to `src/`, but never served: each build moves
 * them out of `dist/` into `.maps/latest/` (ignored by git), `bun run deploy` keeps those of what it uploads in `.maps/`,
 * and `bun run errors` reads them (`scripts/sourcemaps.ts`).
 */
function sourceMaps(): Plugin {
  let out = '';
  return {
    name: 'under-stockholm-source-maps',
    apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir, 'assets'); },
    closeBundle() {
      const names = existsSync(out) ? readdirSync(out).filter((name) => name.endsWith('.map')) : [];
      // A build without maps (`--sourcemap false`) leaves the last build's alone.
      if (!names.length) return;
      const kept = resolve(import.meta.dirname, '.maps/latest');
      rmSync(kept, { recursive: true, force: true });
      mkdirSync(kept, { recursive: true });
      for (const name of names) renameSync(join(out, name), join(kept, name));
    },
  };
}

/**
 * The files the game needs to start (the game's chunk and what it imports), named in each landing page
 * (`<meta name="game-files">`, relative to `assets/`) so the page can fetch them into the cache while the visitor reads
 * (`src/main.ts`).
 */
function gameFiles(): Plugin {
  return {
    name: 'under-stockholm-game-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        if (!bundle) return;
        const files = new Set<string>();
        const visit = (fileName: string) => {
          const chunk = bundle[fileName];
          if (!chunk || files.has(fileName)) return;
          files.add(fileName);
          if (chunk.type !== 'chunk') return;
          for (const next of chunk.imports) visit(next);
        };
        const entry = (path: string) => Object.values(bundle).find((c) => c.type === 'chunk' && c.facadeModuleId === resolve(import.meta.dirname, path))?.fileName;
        const boot = entry('src/game/boot.ts');
        if (!boot) throw new Error('The game files to fetch ahead: no chunk for src/game/boot.ts.');
        visit(boot);
        const content = [...files].map((f) => f.replace(/^assets\//, '')).join(' ');
        return [{ tag: 'meta', attrs: { name: 'game-files', content }, injectTo: 'head' }];
      },
    },
  };
}

/** The landing page in each language, relative to the site root. The first is the default. */
const PAGES = [{ lang: 'sv', path: '' }, { lang: 'en', path: 'en/' }];
/** Latest commit date (YYYY-MM-DD), used for sitemap lastmod and schema dateModified. */
const LAST_MOD = gitLastMod(import.meta.dirname);

/**
 * The site's public address, and the files that need it: link previews, canonical, hreflang, sitemap, llms.txt,
 * Markdown mirrors and the static station directory pages. Build with SITE_URL=https://example.se/ for production.
 * Without it the build points at the local production server (`bun run serve:prod`) so audits pass, and warns.
 */
function site(): Plugin {
  let url = process.env.SITE_URL?.replace(/\/?$/, '/') ?? '';
  let configuredRelay: string | undefined;
  let dev: ViteDevServer | null = null;
  const base = () => url || dev?.resolvedUrls?.local[0] || 'http://localhost:5180/';
  const files: Record<string, { type: string; body: () => string | Uint8Array }> = {
    ...seoFiles({ base, lastMod: LAST_MOD }),
    ...Object.fromEntries(ICONS.map((icon) => [icon.file, { type: 'image/png', body: icon.png }])),
  };
  return {
    name: 'under-stockholm-site',
    configResolved(config) {
      configuredRelay = config.env.VITE_GHOSTS_URL;
      if (url || config.command !== 'build') return;
      url = 'http://localhost:4173/';
      config.logger.warn(`SITE_URL is not set: link previews, canonical and hreflang point at ${url}. Build with SITE_URL=https://… for production.`);
    },
    configureServer(server) {
      dev = server;
      server.middlewares.use((req, res, next) => {
        const rawPath = (req.url ?? '').replace(/^\//, '').split('?')[0];
        const file = files[rawPath] ?? files[`${rawPath.replace(/\/?$/, '/')}index.html`];
        if (!file) return next();
        res.setHeader('content-type', file.type);
        res.end(file.body());
      });
    },
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', base()).replaceAll('%LAST_MOD%', LAST_MOD),
    generateBundle() {
      for (const [fileName, file] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source: file.body() });
      // Rules for the host (Cloudflare reads `_headers`, and so does scripts/serve.ts): every page gets the security
      // headers, built files carry a hash and are cached for good, and AI/Markdown discovery files carry explicit
      // media types and Link headers. Only in the build: the dev server must never cache.
      const headers = securityHeaders({ site: base(), relay: configuredRelay });
      const describe = `Link: <${base()}llms.txt>; rel="describedby"; type="text/plain"`;
      const rules = [
        `/*\n${Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`).join('\n')}`,
        // Keep the workers.dev testing host out of search indexes while custom domains stay indexable.
        `https://*.workers.dev/*\n  X-Robots-Tag: noindex, nofollow`,
        `/assets/*\n  Cache-Control: public, max-age=31536000, immutable`,
        `/\n  ${describe}`,
        `/en/\n  ${describe}`,
        `/stationer/\n  ${describe}`,
        `/en/stations/\n  ${describe}`,
        `/kymlinge/\n  ${describe}`,
        `/en/kymlinge/\n  ${describe}`,
        `/natet/\n  ${describe}`,
        `/en/network/\n  ${describe}`,
        `/forarlage/\n  ${describe}`,
        `/en/driver-mode/\n  ${describe}`,
        `/konst/\n  ${describe}`,
        `/en/art-walk/\n  ${describe}`,
        `/pendeltag/\n  ${describe}`,
        `/en/commuter-trains/\n  ${describe}`,
        `/llms.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/llms-full.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/stationer/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/stations/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/kymlinge/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/kymlinge/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/natet/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/network/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/forarlage/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/driver-mode/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/konst/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/art-walk/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/pendeltag/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
        `/en/commuter-trains/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600`,
      ];
      this.emitFile({ type: 'asset', fileName: '_headers', source: `${rules.join('\n\n')}\n` });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [site(), stripUnapprovedAudio(), gameFiles(), sourceMaps()],
  define: { __BUILD__: JSON.stringify(BUILD) },
  // Plain `bunx vite` too starts away from Vite's default 5173, which other projects on this machine use.
  server: {
    port: 5180,
    proxy: relay ? {
      '/ghosts': { target: relay, ws: true },
      '/feeds': relay,
      '/notes': relay,
      '/perf': relay,
      '/errors': relay,
    } : undefined,
  },
  build: {
    manifest: true,
    target: ['es2022', 'safari15'],
    chunkSizeWarningLimit: 1100,
    // Hidden: written for `bun run errors`, named by no file, and moved out of dist/ by `sourceMaps()`.
    sourcemap: 'hidden',
    rolldownOptions: {
      input: PAGES.map((p) => resolve(import.meta.dirname, p.path, 'index.html')),
    },
  },
});
