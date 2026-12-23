import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const base = { PUBLIC_ORIGIN: 'https://a.example', DATABASE_URL: 'postgres://u:p@h/d', REDIS_URL: 'redis://h', JWT_SECRET: 'x'.repeat(32), SMTP_URL: 'smtp://h' };
describe('extra client addresses', () => {
  it('reads a list, and allows none', () => {
    expect(loadConfig(base).EXTRA_ORIGINS).toEqual([]);
    expect(loadConfig({ ...base, EXTRA_ORIGINS: 'https://b.example, https://www.b.example' }).EXTRA_ORIGINS).toEqual(['https://b.example', 'https://www.b.example']);
  });
  it('refuses anything but a bare origin', () => {
    for (const o of ['*', 'b.example', 'https://b.example/', 'https://b.example/path']) expect(() => loadConfig({ ...base, EXTRA_ORIGINS: o })).toThrow();
  });
});
