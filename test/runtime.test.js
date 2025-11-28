import { expect } from 'chai';
import { getRuntime, fatal } from '../bin/ha-ctl.js';
import { loadRuntime as loadRuntimeRegister } from '../bin/registerHa.js';

describe('runtime resolution', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('getRuntime prefers env override when available', () => {
    process.env.RUNTIME = 'yarn';
    const runtime = getRuntime((cmd) => cmd === 'yarn');
    expect(runtime).to.equal('yarn');
  });

  it('getRuntime falls back in order pnpm → yarn → npm', () => {
    delete process.env.RUNTIME;
    const order = ['pnpm', 'yarn', 'npm'];
    // Simulate only npm available
    const r1 = getRuntime((cmd) => cmd === 'npm');
    expect(r1).to.equal('npm');
    // Simulate yarn and npm available
    const r2 = getRuntime((cmd) => cmd === 'yarn' || cmd === 'npm');
    expect(r2).to.equal('yarn');
    // Simulate all available
    const r3 = getRuntime(() => true);
    expect(r3).to.equal('pnpm');
  });

  it('ignores invalid RUNTIME env and auto-detects', () => {
    process.env.RUNTIME = 'foo';
    const r = getRuntime((cmd) => cmd === 'npm');
    expect(r).to.equal('npm');
  });

  it('register loadRuntime mirrors selection logic', () => {
    delete process.env.RUNTIME;
    const r = loadRuntimeRegister((cmd) => cmd === 'yarn');
    expect(r).to.equal('yarn');
  });

  it('fatal prints styled box and calls process.exit(1)', () => {
    const logs = [];
    const origError = console.error;
    console.error = (msg) => logs.push(String(msg));
    const origExit = process.exit;
    let exitCode;
    // @ts-ignore
    process.exit = (code) => { exitCode = code; throw new Error('exit'); };
    try {
      fatal('Test message');
    } catch (e) {
      // swallow our forced exit error
    } finally {
      console.error = origError;
      // @ts-ignore
      process.exit = origExit;
    }
    expect(exitCode).to.equal(1);
    // Ensure box elements are present
    const combined = logs.join('\n');
    expect(combined).to.contain('Runtime Not Found');
    expect(combined).to.contain('Please install one of: pnpm, yarn, npm');
    expect(combined).to.contain('Test message');
  });
});
