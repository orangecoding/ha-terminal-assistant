#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import dotenv from 'dotenv';
import chalk from 'chalk';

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
 * 1. Persist environment variable to the user shell.
 *    Works for bash, zsh, fish (fallback to .profile).
 */
function persistProjectRoot(cwd) {
  const shell = process.env.SHELL || '';
  const envVar = `export HA_CTL_PROJECT_ROOT="${cwd}"`;
  let profilePath;

  if (shell.includes('zsh')) profilePath = `${os.homedir()}/.zshrc`;
  else if (shell.includes('bash')) profilePath = `${os.homedir()}/.bashrc`;
  else if (shell.includes('fish')) profilePath = `${os.homedir()}/.config/fish/config.fish`;
  else profilePath = `${os.homedir()}/.profile`;

  execSync(`echo '\\n# ha project root\\n${envVar}\\n' >> ${profilePath}`);
  console.log(`✅ HA_CTL_PROJECT_ROOT set to ${cwd} in ${profilePath}`);
}

/**
 * Runtime resolution utilities
 */
/**
 * Check whether a command exists on PATH.
 * @param {string} cmd - Command name, e.g. "pnpm".
 * @returns {boolean}
 */
export function isCmdAvailable(cmd) {
  try {
    if (process.platform === 'win32') {
      execSync(`where ${cmd}`, { stdio: 'ignore' });
    } else {
      execSync(`command -v ${cmd}`, { stdio: 'ignore', shell: '/bin/bash' });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Print a styled error box and exit the process with status 1.
 * @param {string} message
 */
export function fatal(message) {
  const header = '┌──────────────────────────────────────────┐';
  const title  = '│           ⚠ Runtime Not Found ⚠          │';
  const sep    = '├──────────────────────────────────────────┤';
  const body   = `│ ${message.padEnd(40, ' ')} │`;
  const empty  = '│                                          │';
  const advise = '│ Please install one of: pnpm, yarn, npm   │';
  const footer = '└──────────────────────────────────────────┘';

  console.error('\n' + chalk.redBright(header));
  console.error(chalk.redBright(title));
  console.error(chalk.redBright(sep));
  console.error(chalk.redBright(body));
  console.error(chalk.redBright(empty));
  console.error(chalk.redBright(advise));
  console.error(chalk.redBright(footer));
  process.exit(1);
}

/**
 * Resolve runtime from env or auto-detect in order pnpm → yarn → npm.
 * Exits with a styled error if none is available.
 * @returns {('pnpm'|'yarn'|'npm')}
 */
export function loadRuntime(checkAvail = isCmdAvailable) {
  const val = (process.env.RUNTIME || '').toLowerCase();
  const allowed = new Set(['pnpm', 'yarn', 'npm']);
  if (val && allowed.has(val)) {
    if (!checkAvail(val)) fatal(`Selected runtime "${val}" is not installed on your system.`);
    return val;
  }
  const order = ['pnpm', 'yarn', 'npm'];
  for (const r of order) if (checkAvail(r)) return r;
  fatal('No supported JavaScript runtime found (pnpm, yarn, npm).');
}

export function main() {
  const cwd = process.cwd();
  ensurePkgJson(cwd);
  persistProjectRoot(cwd);

  // 2. Link project globally so "ha" command becomes available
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
      // Example result: yarn global add file:/abs/path/to/project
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
