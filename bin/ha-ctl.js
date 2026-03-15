#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isCmdAvailable, fatal, resolveRuntime } from './runtime.js';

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
 * Resolve runtime from environment or auto-detect (pnpm → yarn → npm).
 * Re-exported so the test suite can import it from this module directly.
 */
export { isCmdAvailable, fatal };
export const getRuntime = resolveRuntime;

export function main(argv = process.argv) {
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

  let runArgs;
  if (runtime === 'pnpm') {
    runArgs = ['run', cmd, ...args];
  } else if (runtime === 'npm') {
    runArgs = ['run', cmd, ...(args.length ? ['--', ...args] : [])];
  } else {
    // yarn
    runArgs = ['run', cmd, ...args];
  }

  const child = spawn(runtime, runArgs, { stdio: 'inherit', cwd: projectRoot });
  child.on('exit', code => process.exit(code ?? 0));
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}

export default { main, getRuntime, isCmdAvailable, fatal };
