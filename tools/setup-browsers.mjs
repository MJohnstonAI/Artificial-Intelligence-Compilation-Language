// Installs the Chromium build pinned by the locked @playwright/test version into ./.browsers (git-ignored).
// Browser acceptance checks are mandatory evidence; they never silently skip when Chromium is missing.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(root, '.browsers') };
const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const run = spawnSync(process.execPath, [cli, 'install', 'chromium'], { stdio: 'inherit', env });
process.exit(run.status ?? 1);
