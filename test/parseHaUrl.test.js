import { expect } from 'chai';
import { parseHaUrl } from '../index.js';

describe('parseHaUrl', () => {
  it('accepts a bare host:port', () => {
    expect(parseHaUrl('192.168.1.10:8123')).to.equal('192.168.1.10:8123');
  });

  it('strips ws:// prefix', () => {
    expect(parseHaUrl('ws://192.168.1.10:8123')).to.equal('192.168.1.10:8123');
  });

  it('strips wss:// prefix', () => {
    expect(parseHaUrl('wss://homeassistant.local:8123')).to.equal('homeassistant.local:8123');
  });

  it('strips http:// prefix', () => {
    expect(parseHaUrl('http://192.168.1.10:8123')).to.equal('192.168.1.10:8123');
  });

  it('strips https:// prefix and trailing path', () => {
    expect(parseHaUrl('https://192.168.1.10:8123/api/websocket')).to.equal('192.168.1.10:8123');
  });

  it('accepts a hostname without IP', () => {
    expect(parseHaUrl('homeassistant.local:8123')).to.equal('homeassistant.local:8123');
  });

  it('throws on missing port', () => {
    expect(() => parseHaUrl('192.168.1.10')).to.throw(/not a valid host:port/);
  });

  it('throws on port out of range', () => {
    expect(() => parseHaUrl('192.168.1.10:99999')).to.throw(/out of range/);
  });

  it('throws on empty string', () => {
    expect(() => parseHaUrl('')).to.throw(/not a valid host:port/);
  });
});
