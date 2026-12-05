import adapter from '@sveltejs/adapter-static'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { join, extname } from 'node:path'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { allowStale, checkBundle, describeProblems } from '../../tools/build-freshness.mjs'

// Set WASM_CONFIG=Release to serve the trimmed Release AppBundle that ships (built with
// `dotnet publish -c Release src/WasmEditor`) instead of the Debug one. For profiling with
// per-method native frames instead of one opaque interpreter loop, add -p:RunAOTCompilation=true.
const wasmConfig = process.env.WASM_CONFIG === 'Release' ? 'Release' : 'Debug'
const appBundleDir = fileURLToPath(
  new URL(`../WasmEditor/bin/${wasmConfig}/net11.0/browser-wasm/AppBundle`, import.meta.url)
)

const mimeTypes: Record<string, string> = {
  '.js': 'application/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.dll': 'application/octet-stream',
  '.dat': 'application/octet-stream',
  '.blat': 'application/octet-stream',
  '.pdb': 'application/octet-stream',
}

// Overridable so multiple dev.sh instances (e.g. main checkout + a PR worktree) can run
// concurrently without port clashes — see dev.sh's --port flag.
const appShellPort = Number(process.env.PORT) || 5174
const playerPort = Number(process.env.WASM_PLAYER_PORT) || 5175

// CI workflows set PUBLIC_APPSHELL_VERSION explicitly (to github.sha or github.ref_name);
// locally it's blank, so fall back to the repo-root VERSION file — the same source
// WasmPlayer's inject-version.mjs uses — so `npm run dev`/plain `npm run build` show a real version too.
// Where the app is served from. Also exposed to the app as #lib/base-path.ts's `base`.
const basePath = (process.env.BASE_PATH ?? '') as '' | `/${string}`

if (!process.env.PUBLIC_APPSHELL_VERSION) {
  try {
    const versionFile = fileURLToPath(new URL('../../VERSION', import.meta.url))
    process.env.PUBLIC_APPSHELL_VERSION = readFileSync(versionFile, 'utf8').trim()
  } catch {
    // no VERSION file to read — banner falls back to "dev"
  }
}

export default defineConfig({
  // Vite clears the terminal on startup (and on file changes) by default,
  // which wipes out dev.sh's own printed URLs (Home/WasmPlayer/WasmEditor)
  // once Vite finishes starting last — this is the one place those URLs are
  // visible, so keep them on screen instead.
  clearScreen: false,
  define: {
    __APP_BASE_PATH__: JSON.stringify(basePath)
  },
  plugins: [
    tailwindcss(),
    // SvelteKit 3 takes its config here; there's no svelte.config.js any more.
    sveltekit({
      preprocess: vitePreprocess(),
      adapter: adapter({ fallback: 'index.html' }),
      paths: { base: basePath },
      // SvelteKit 3 polls for new deployments hourly by default. Nothing here
      // uses the result (updated.current), so keep SvelteKit 2's no polling.
      version: { pollInterval: 0 }
    }),
    {
      name: 'wasm-appbundle',
      configureServer(server) {
        // The editor's own code is compiled from source, but the WasmEditor AppBundle is
        // served as it was last built: refuse one that is older than its source, as after a
        // branch switch or in a reused worktree it would be running old code.
        const stale = describeProblems([checkBundle('wasmeditor', { config: wasmConfig })])
        if (stale) {
          if (!allowStale()) throw new Error(stale)
          server.config.logger.warn(stale)
        }
        server.middlewares.use('/AppBundle', async (req, res, next) => {
          try {
            const filePath = join(appBundleDir, req.url?.split('?')[0] ?? '')
            const data = await readFile(filePath)
            const ext = extname(filePath)
            res.setHeader('Content-Type', mimeTypes[ext] ?? 'application/octet-stream')
            res.end(data)
          } catch {
            next()
          }
        })
      }
    }
  ],
  server: {
    port: appShellPort,
    // Fail rather than move to the next free port: dev.sh prints this port, and
    // the WasmPlayer on the port after it belongs to this checkout.
    strictPort: true,
    fs: {
      // The fonts built into the player (#lib/builtin-fonts.ts), which the editor shows too
      // and the player's map code, which the editor's map uses (#lib/map.ts)
      allow: [
        searchForWorkspaceRoot(process.cwd()),
        fileURLToPath(new URL('../WasmPlayer/wwwroot/fonts', import.meta.url)),
        fileURLToPath(new URL('../WasmPlayer/ui-v2/src/map', import.meta.url)),
        // and its Debugger, which the editor's Debugger panel is (#lib/debugger.ts)
        fileURLToPath(new URL('../WasmPlayer/ui-v2/src/debugger', import.meta.url))
      ]
    },
    proxy: {
      // Proxy WasmPlayer through the same origin so BroadcastChannel works between editor and player tabs.
      '/player': {
        target: `http://localhost:${playerPort}`,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/player/, ''),
      },
      // /api and /game-resource are WasmPlayer's own literal route names (its
      // dev-server.mjs matches on them directly), not namespaced under
      // /player — so these are forwarded unrewritten, unlike /player above.
      // Needed because a loaded game (/player/?id=...) pulls in WasmPlayer's
      // own dev-only quest-config.js, which points textAdventuresApiRoot at
      // the root-relative '/api/' — that resolves against whatever origin the
      // browser is actually on (this Vite server, once proxied under
      // /player/), not WasmPlayer's own, so without this the game 404s
      // fetching itself.
      '/api': { target: `http://localhost:${playerPort}`, changeOrigin: true },
      '/game-resource': { target: `http://localhost:${playerPort}`, changeOrigin: true },
    },
  }
})
