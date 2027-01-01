import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

test('loadConfig applies safe defaults', () => {
  const cfg = loadConfig({});
  assert.equal(cfg.port, 3000);
  assert.equal(cfg.nodeEnv, 'development');
  assert.equal(cfg.isProduction, false);
  assert.equal(cfg.db.host, 'localhost');
  assert.equal(cfg.db.port, 5432);
  assert.equal(cfg.db.ssl, false);
});

test('loadConfig enables SSL in production when DB_SSL=true', () => {
  const cfg = loadConfig({
    NODE_ENV: 'production',
    PORT: '8080',
    DB_SSL: 'true',
  });
  assert.equal(cfg.port, 8080);
  assert.equal(cfg.isProduction, true);
  assert.deepEqual(cfg.db.ssl, { rejectUnauthorized: true });
});

test('loadConfig throws on invalid PORT', () => {
  assert.throws(() => loadConfig({ PORT: '99999' }), /Invalid PORT/);
});
