import { cp, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(packageDir, '../..');
const publicDir = resolve(packageDir, 'public');

// Publish the single root source-of-truth SQL alongside the static app.
await cp(resolve(repoRoot, 'supabase_setup.sql'), resolve(publicDir, 'supabase_setup.sql'));
const vite = resolve(packageDir, 'node_modules/.bin/vite');
const result = spawnSync(vite, ['build', '--config', 'vite.config.ts', '--base', './'], {
  cwd: packageDir,
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT ?? '4173', BASE_PATH: './' },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const artifactOutput = resolve(packageDir, 'dist/public');
const pagesOutput = resolve(repoRoot, 'dist');
await rm(pagesOutput, { recursive: true, force: true });
await mkdir(pagesOutput, { recursive: true });
await cp(artifactOutput, pagesOutput, { recursive: true });
console.info('GitHub Pages files are ready in the repository dist/ folder.');
