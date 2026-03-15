#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import dotenv from 'dotenv';
import { isCmdAvailable, fatal, resolveRuntime } from './runtime.js';

/**
 * HA Terminal Assistant – registration helper.
 *
 * Responsibilities:
 * 1) Persist the environment variable `HA_CTL_PROJECT_ROOT` in the user's
 *    shell profile so that the `ha` wrapper knows where the project lives.
 * 2) Link the current project globally using the selected or auto-detected
 *    JavaScript runtime (pnpm/yarn/npm) so that the `ha` command is on PATH.
 *
 * Environment variables:
 * - RUNTIME: Optional preference for one of "pnpm", "yarn", or "npm".
 */

// Load optional .env for `runtime`
dotenv.config();

function ensurePkgJson(cwd) {
  const pkgPath = resolve(cwd, 'package.json');
  if (!existsSync(pkgPath)) {
    console.error('No package.json found in current directory.');
    process.exit(1);
  }
  return pkgPath;
}

/**
 * Persist HA_CTL_PROJECT_ROOT to the user's shell profile.
 * Uses fs.appendFileSync to avoid any shell injection risk.
 * @param {string} cwd - Absolute path to the project root.
 */
function persistProjectRoot(cwd) {
  const shell = process.env.SHELL || '';
  let profilePath;

  if (shell.includes('zsh')) profilePath = resolve(os.homedir(), '.zshrc');
  else if (shell.includes('bash')) profilePath = resolve(os.homedir(), '.bashrc');
  else if (shell.includes('fish')) profilePath = resolve(os.homedir(), '.config/fish/config.fish');
  else profilePath = resolve(os.homedir(), '.profile');

  // Write the export line safely using the Node.js fs API — no shell involved.
  const envLine = `\n# ha project root\nexport HA_CTL_PROJECT_ROOT="${cwd}"\n`;
  appendFileSync(profilePath, envLine, 'utf8');
  console.log(`✅ HA_CTL_PROJECT_ROOT set to ${cwd} in ${profilePath}`);
}

/**
 * Resolve runtime from env or auto-detect in order pnpm → yarn → npm.
 * Re-exported so the test suite can import it from this module directly.
 */
export { isCmdAvailable, fatal };
export const loadRuntime = resolveRuntime;

export function main() {
  const cwd = process.cwd();
  ensurePkgJson(cwd);
  persistProjectRoot(cwd);

  // Link project globally so "ha" command becomes available
  const runtime = loadRuntime();
  try {
    if (runtime === 'pnpm') {
      execSync('pnpm link --global', { stdio: 'inherit' });
      console.log('✅ Project linked globally via pnpm.');
    } else if (runtime === 'npm') {
      execSync('npm link', { stdio: 'inherit' });
      console.log('✅ Project linked globally via npm.');
    } else {
      // yarn: use global add with ABSOLUTE file path. "file:." can break on Yarn v1.
      const absFileSpec = `file:${cwd}`;
      execSync(`yarn global add ${absFileSpec}`, { stdio: 'inherit' });
      console.log('✅ Project linked globally via yarn.');
    }
  } catch (err) {
    console.error('❌ Failed to link project globally.');
    process.exit(1);
  }
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}

export default { main, loadRuntime, isCmdAvailable, fatal };
