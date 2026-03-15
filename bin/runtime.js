#!/usr/bin/env node
import { execSync } from 'node:child_process';
import chalk from 'chalk';

/**
 * Shared runtime utilities for ha-ctl.js and registerHa.js.
 *
 * Provides command availability checking, styled fatal error output,
 * and runtime (pnpm/yarn/npm) auto-detection.
 */

/**
 * Check whether a command is available on PATH.
 * Only allows known safe command names to prevent any shell injection.
 * @param {string} cmd - Command name, must be one of: pnpm, yarn, npm.
 * @returns {boolean}
 */
export function isCmdAvailable(cmd) {
  // Restrict to known-safe runtime names; never interpolate arbitrary user input.
  const safeCommands = new Set(['pnpm', 'yarn', 'npm']);
  if (!safeCommands.has(cmd)) return false;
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
 * Print a styled fatal error box and exit the process with status 1.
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
 * @param {(cmd: string) => boolean} checkAvail - Availability checker (injectable for tests).
 * @returns {('pnpm'|'yarn'|'npm')}
 */
export function resolveRuntime(checkAvail = isCmdAvailable) {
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
