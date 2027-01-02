#!/usr/bin/env node
// Dev server for WasmPlayer — serves the Debug AppBundle.
// Run: node dev-server.mjs
// Then open: http://localhost:5175/?url=/examples/simple.aslx
// A QV7 game: http://localhost:5175/?url=/qv7-examples/cloak-of-darkness.qvg
//
// Proxy routes (dev only — avoids CORS issues during local development):
//   /api/                        → https://textadventures.co.uk/api/
//                                  (rewrites SourceGameUrl in JSON responses)
//   /game-resource/<encoded-url> → fetches the game file from the encoded URL
//   /qv7-examples/<name>.qvg      → src/qv7/examples/<name>/ as a .qvg package,
//                                  built on each request by src/qv7's packager

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowStale, checkBundle, describeProblems } from '../../tools/build-freshness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isRelease = process.argv.includes('--release');
const config = isRelease ? 'Release' : 'Debug';
const appBundleDir = path.resolve(__dirname, `bin/${config}/net11.0/browser-wasm/AppBundle`);
const examplesDir = path.resolve(__dirname, '../../examples');
const e2eFixturesDir = path.resolve(__dirname, '../../tests/e2e/fixtures');
const qv7ExamplesDir = path.resolve(__dirname, '../qv7/examples');
const port = Number(process.env.WASM_PLAYER_PORT) || 5175;

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.dat': 'application/octet-stream',
  '.blat': 'application/octet-stream',
  '.aslx': 'application/xml',
  '.asl': 'text/plain',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
};

// Decodes a request path for looking up a file on disk, so an asset whose
// name has a space (requested as `door%20creak.mp3`) is found. Returns null
// for a malformed escape or a decoded NUL, which no file name can contain.
// The proxy routes below use the raw path instead: /api/ forwards it as it
// arrived, and /game-resource/ decodes its own embedded URL.
function decodePath(urlPath) {
  try {
    const decoded = decodeURIComponent(urlPath);
    return decoded.includes('\0') ? null : decoded;
  } catch {
    return null;
  }
}

function badRequest(res) {
  res.writeHead(400);
  res.end('Bad request path');
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end(`Not found: ${filePath}`);
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  let urlPath = req.url?.split('?')[0] ?? '/';
  if (urlPath === '/') urlPath = '/index.html';

  // QV7 example games, packaged as the player gets a published game: a .qvg with Core
  // frozen in. Packaged on each request, so an edit to a .qv file shows on reload.
  if (urlPath.startsWith('/qv7-examples/') && urlPath.endsWith('.qvg')) {
    const name = decodePath(urlPath.slice('/qv7-examples/'.length, -'.qvg'.length));
    if (name === null || !/^[\w-]+$/.test(name)) { badRequest(res); return; }
    const dir = path.join(qv7ExamplesDir, name);
    if (!fs.existsSync(path.join(dir, 'qv.json'))) { res.writeHead(404); res.end(); return; }
    try {
      const { packageGame } = await import('../qv7/src/node.ts');
      const bytes = packageGame(dir);
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' });
      res.end(Buffer.from(bytes));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(String(err?.message ?? err));
    }
    return;
  }

  if (urlPath.startsWith('/examples/')) {
    const relPath = decodePath(urlPath.slice('/examples/'.length));
    if (relPath === null) { badRequest(res); return; }
    const filePath = path.join(examplesDir, relPath);
    if (!filePath.startsWith(examplesDir)) { res.writeHead(403); res.end(); return; }
    serveFile(res, filePath);
    return;
  }

  // Serves e2e regression-test fixture games (tests/e2e/fixtures/*.aslx) the
  // same way /examples/ does. A ?url= game's own resources (e.g. a fixture's
  // <javascript src="foo.js">) load from beside it, so from here too; the
  // fallback below also serves them for a request made bare, relative to this
  // server's own origin.
  if (urlPath.startsWith('/e2e-fixtures/')) {
    const relPath = decodePath(urlPath.slice('/e2e-fixtures/'.length));
    if (relPath === null) { badRequest(res); return; }
    const filePath = path.join(e2eFixturesDir, relPath);
    if (!filePath.startsWith(e2eFixturesDir)) { res.writeHead(403); res.end(); return; }
    serveFile(res, filePath);
    return;
  }

  // Serve quest-config.js with a dev-local API root so requests route through this proxy.
  // In production the deployed quest-config.js carries the absolute textadventures.co.uk URL.
  if (urlPath === '/quest-config.js') {
    const body = `window.QuestVivaConfig = { textAdventuresApiRoot: '/api/' };\n`;
    res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-cache' });
    res.end(body);
    return;
  }

  // Proxy /api/ → https://textadventures.co.uk/api/.
  // Rewrites SourceGameUrl in JSON responses so the game file also comes through this proxy.
  if (urlPath.startsWith('/api/')) {
    try {
      const target = `https://textadventures.co.uk${urlPath}`;
      const apiRes = await fetch(target);
      const contentType = apiRes.headers.get('content-type') ?? 'application/json';
      let body = await apiRes.text();
      if (contentType.includes('application/json')) {
        try {
          const json = JSON.parse(body);
          if (json.sourceGameUrl) {
            json.sourceGameUrl = `/game-resource/${encodeURIComponent(json.sourceGameUrl)}`;
          }
          if (json.resourceRoot) {
            // The trailing / lets the player resolve a file name against it (new URL(name, root)),
            // which /game-resource/ below appends to the real resource root.
            json.resourceRoot = `/game-resource/${encodeURIComponent(json.resourceRoot)}/`;
          }
          body = JSON.stringify(json);
        } catch { /* leave body as-is if JSON parse fails */ }
      }
      res.writeHead(apiRes.status, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch (e) {
      res.writeHead(502);
      res.end(`Proxy error: ${e.message}`);
    }
    return;
  }

  // Proxy /game-resource/<encoded-url> → fetch the actual game file.
  // Used because the direct game file URL may also be blocked by CORS in dev.
  // /game-resource/<encoded-resource-root>/<file> is a file under a game's resourceRoot (see /api/ above).
  if (urlPath.startsWith('/game-resource/')) {
    const rest = urlPath.slice('/game-resource/'.length);
    const slash = rest.indexOf('/');
    let targetUrl;
    try {
      targetUrl = slash === -1 ? decodeURIComponent(rest) : decodeURIComponent(rest.slice(0, slash)) + rest.slice(slash + 1);
    } catch { badRequest(res); return; }
    try {
      const gameRes = await fetch(targetUrl);
      res.writeHead(gameRes.status, {
        'Content-Type': gameRes.headers.get('content-type') ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(Buffer.from(await gameRes.arrayBuffer()));
    } catch (e) {
      res.writeHead(502);
      res.end(`Proxy error: ${e.message}`);
    }
    return;
  }

  // A fixture's own external resources requested bare, relative to this
  // server's origin (see the /e2e-fixtures/ comment above). Checked before
  // falling back to the AppBundle.
  const filePathPart = decodePath(urlPath);
  if (filePathPart === null) { badRequest(res); return; }
  const fixtureFilePath = path.join(e2eFixturesDir, filePathPart);
  if (fixtureFilePath.startsWith(e2eFixturesDir) && fs.existsSync(fixtureFilePath)) {
    serveFile(res, fixtureFilePath);
    return;
  }

  const filePath = path.join(appBundleDir, filePathPart);
  if (!filePath.startsWith(appBundleDir)) { res.writeHead(403); res.end(); return; }
  serveFile(res, filePath);
});

// This serves the AppBundle as it was last built, so refuse one that is older than its
// source: after a branch switch, or in a reused worktree, it would be running old code.
const stale = describeProblems([checkBundle('wasmplayer', { config })]);
if (stale) {
  console.error(stale);
  if (!allowStale()) process.exit(1);
}

server.listen(port, () => {
  console.log(`WasmPlayer dev server (${config}) running at http://localhost:${port}/`);
  console.log(`Serving: ${appBundleDir}`);
  console.log(`Try: http://localhost:${port}/?url=/examples/simple.aslx`);
  console.log('Press Ctrl+C to stop.');
});
