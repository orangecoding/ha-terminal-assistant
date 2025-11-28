#!/usr/bin/env node
import { spawn, execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import chalk from 'chalk';

/**
 * HA Terminal Assistant – command wrapper.
 *
 * Resolves the configured project root and preferred JavaScript runtime
 * (pnpm/yarn/npm), then executes a package.json script within that root.
 *
 * Environment variables:
 * - HA_CTL_PROJECT_ROOT: Absolute path to the project root directory.
 * - RUNTIME: Optional preference for one of "pnpm", "yarn", or "npm".
 */

// Load .env to obtain `RUNTIME`
dotenv.config();

// Defer main execution so the module can be imported safely in tests
function resolveProjectRoot() {
  return process.env.HA_CTL_PROJECT_ROOT;
}

/**
 * Check whether a command is available on PATH.
 * @param {string} cmd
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
 * Resolve runtime from environment or auto-detect (pnpm → yarn → npm).
 * @returns {('pnpm'|'yarn'|'npm')}
 */
export function getRuntime(checkAvail = isCmdAvailable) {
  const val = (process.env.RUNTIME || '').toLowerCase();
  const allowed = new Set(['pnpm', 'yarn', 'npm']);
  if (val && allowed.has(val)) {
    if (!checkAvail(val)) fatal(`Selected runtime "${val}" is not installed on your system.`);
    return val;
  }
  // Auto-detect preference order
  const order = ['pnpm', 'yarn', 'npm'];
  for (const r of order) if (checkAvail(r)) return r;
  fatal('No supported JavaScript runtime found (pnpm, yarn, npm).');
}

/**
 * Print a styled fatal error and exit the process.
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

export function main(argv = process.argv) {
  // Support both historical and current env var names
  const projectRoot = resolveProjectRoot();

  if (!projectRoot) {
    console.error('❌ Project root variable is not set.');
    console.error('Please run one of the following in your project root to register:');
    console.error('  - pnpm run register');
    console.error('  - npm run register');
    console.error('  - yarn run register');
    process.exit(1);
  }

  const pkgPath = resolve(projectRoot, 'package.json');

  if (!existsSync(pkgPath)) {
    console.error(`❌ package.json not found at ${pkgPath}`);
    process.exit(1);
  }

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const scripts = pkg.scripts || {};
  const [, , cmd, ...args] = argv;

  if (!cmd) {
    console.error('No command provided.\nAvailable scripts:');
    Object.keys(scripts).forEach(name => console.error('  - ' + name));
    process.exit(1);
  }

  if (!scripts[cmd]) {
    console.error(`Unknown command "${cmd}".\nAvailable scripts:`);
    Object.keys(scripts).forEach(name => console.error('  - ' + name));
    process.exit(1);
  }

  const runtime = getRuntime();

  // Run the chosen script inside the configured project root using selected runtime.
  let bin = runtime;
  let runArgs;
  if (runtime === 'pnpm') {
    runArgs = ['run', cmd, ...args];
  } else if (runtime === 'npm') {
    runArgs = ['run', cmd, ...(args.length ? ['--', ...args] : [])];
  } else {
    // yarn
    runArgs = ['run', cmd, ...args];
  }

  const child = spawn(bin, runArgs, { stdio: 'inherit', cwd: projectRoot });
  child.on('exit', code => process.exit(code ?? 0));
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}

export default { main, getRuntime, isCmdAvailable, fatal };
