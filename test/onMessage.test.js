import { expect } from 'chai';
import { onMessage, authenticate } from '../index.js';

describe('onMessage dispatcher', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv, HATOKEN: 'test-token', SPINNER: '0' };
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('sends auth message when receiving auth_required', () => {
    const sent = [];
    const ws = { send: (msg) => sent.push(msg) };
    const msg = JSON.stringify({ type: 'auth_required' });
    onMessage(ws, msg);
    expect(sent).to.have.length(1);
    const payload = JSON.parse(sent[0]);
    expect(payload.type).to.equal('auth');
    expect(payload.access_token).to.equal('test-token');
  });

  it('exits on auth_invalid with error', () => {
    const ws = { readyState: 1, close: () => {} };
    const msg = JSON.stringify({ type: 'auth_invalid', message: 'bad token' });
    let exitCode;
    const origExit = process.exit;
    // @ts-ignore
    process.exit = (code) => { exitCode = code; throw new Error('exit'); };
    try {
      onMessage(ws, msg);
    } catch (e) {
      // swallow forced exit
    } finally {
      // @ts-ignore
      process.exit = origExit;
    }
    expect(exitCode).to.equal(0); // exitHandler exits with 0
  });
});
