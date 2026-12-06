/*
 * Notecraft top-level front-end build.
 * ----------------------------------
 * The site is built here so the finished files land in this project folder's
 * own `dist/` (the front end's tooling keeps writing to `frontend/dist/`).
 *
 * Node.js must be on PATH before running this file:
 *   node build-frontend.mjs          build the front end and publish to dist/
 *   node build-frontend.mjs --publish-only
 *                                    copy an existing frontend/dist/ into dist/
 *
 * It runs the front end's own tools through the Node.js that started it, so no
 * package manager has to be on PATH.
 *
 * On a machine where the Rollup native binding is rejected by macOS code
 * signing, copy the WebAssembly build of the same version over Rollup's own
 * dist folder, keeping the original native.js:
 *   cp -R node_modules/.pnpm/@rollup+wasm-node@X/node_modules/@rollup/wasm-node/dist/. \
 *         node_modules/.pnpm/rollup@X/node_modules/rollup/dist/ --exclude wasm-node
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = join(here, 'frontend');
const target = join(here, 'dist');
const args = process.argv.slice(2);

// NOTECRAFT_PREVIEW=1 makes a build that runs on an example
// workspace and no server behind them, for opening and comparing the design.
const preview = process.env.NOTECRAFT_PREVIEW === '1' || process.argv.includes('--preview');
if (preview) process.env.NOTECRAFT_VITE_PREVIEW = '1';

if (!existsSync(join(frontend, 'package.json'))) {
  console.error('frontend/package.json is missing, so there is nothing to build.');
  process.exit(1);
}

/* 1. Dependencies. Their own lock file decides the versions, so the command is
      chosen by what is present, not by what is installed. Skipped with
      --publish-only, which is how the front end's own script reuses this file. */
const publishOnly = args.includes('--publish-only');

if (!publishOnly && !existsSync(join(frontend, 'node_modules'))) {
  if (existsSync(join(frontend, 'pnpm-lock.yaml'))) {
    console.error('Install the front-end dependencies first, for example:\n  cd frontend && corepack pnpm install --frozen-lockfile');
    process.exit(1);
  }
  console.log('Installing front-end dependencies with npm ci…');
  const result = spawnSync('npm', ['ci'], { cwd: frontend, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error || result.status !== 0) {
    console.error('npm ci failed. Install the dependencies in frontend/ by hand, then run this again.');
    process.exit(result.status ?? 1);
  }
}

/* 2. Build. The command is run through the Node.js that started this file, so
      it works whether or not a package manager is on PATH. */
if (!publishOnly) {
  console.log('Building the front end…');
  const types = spawnSync(process.execPath, [join(frontend, 'node_modules', 'typescript', 'bin', 'tsc'), '-b'], { cwd: frontend, stdio: 'inherit' });
  if (types.status !== 0) {
    console.error('The front end has type errors; see the output above.');
    process.exit(types.status ?? 1);
  }
  // Vite's package does not export its own bin path, so the file is located
  // directly (its "bin" entry is bin/vite.js, as it is in every release).
  const viteBin = join(frontend, 'node_modules', 'vite', 'bin', 'vite.js');
  const build = spawnSync(process.execPath, [viteBin, 'build'], {
    cwd: frontend,
    stdio: 'inherit',
    env: { ...process.env, NOTECRAFT_VITE_PREVIEW: preview ? '1' : '' },
  });
  if (build.status !== 0) {
    console.error('The front-end build failed; see the output above.');
    process.exit(build.status ?? 1);
  }
}

const from = join(frontend, 'dist');
if (!existsSync(join(from, 'index.html'))) {
  console.error('The build finished but produced no front page in frontend/dist/.');
  process.exit(1);
}

/* 3. Publish the finished files where this project keeps them, without
      touching the copy the front end owns. */
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(from, target, { recursive: true });

const written = ['index.html', 'assets', 'favicon.svg'].filter((name) => existsSync(join(target, name)));
console.log(`\nDone. The built site is in ${resolve(target)} (${written.join(', ')}).`);
