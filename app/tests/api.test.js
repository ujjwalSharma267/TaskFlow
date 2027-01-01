import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { createMetrics } from '../src/metrics.js';
import { createApp } from '../src/app.js';

function createFakeDb(initialTasks = []) {
  let nextId = initialTasks.length + 1;
  let healthy = true;
  const tasks = [...initialTasks];

  return {
    setHealthy(value) {
      healthy = value;
    },
    async ping() {
      if (!healthy) throw new Error('db down');
      return true;
    },
    async listTasks() {
      return [...tasks];
    },
    async createTask(title) {
      const task = {
        id: nextId++,
        title,
        done: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      tasks.unshift(task);
      return task;
    },
    async updateTask(id, patch) {
      const task = tasks.find((t) => t.id === id);
      if (!task) return null;
      if (patch.title !== undefined) task.title = patch.title;
      if (patch.done !== undefined) task.done = patch.done;
      return task;
    },
    async deleteTask(id) {
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) return false;
      tasks.splice(idx, 1);
      return true;
    },
  };
}

async function withServer(db, run) {
  const config = loadConfig({ NODE_ENV: 'test', APP_VERSION: '1.0.0-test', GIT_SHA: 'abc123' });
  const logger = createLogger(config);
  const metrics = createMetrics();
  const app = createApp({ config, logger, metrics, db });

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run({ baseUrl, app });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('healthz, readyz, info, and metrics endpoints respond properly', async () => {
  const db = createFakeDb();
  await withServer(db, async ({ baseUrl, app }) => {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.equal(
      health.headers.get('permissions-policy'),
      'camera=(), microphone=(), geolocation=()'
    );
    assert.equal(health.headers.get('cross-origin-embedder-policy'), 'require-corp');
    assert.match(health.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);

    const ready = await fetch(`${baseUrl}/readyz`);
    assert.equal(ready.status, 200);

    const info = await fetch(`${baseUrl}/api/info`);
    assert.equal(info.status, 200);
    const infoBody = await info.json();
    assert.equal(infoBody.gitSha, 'abc123');

    db.setHealthy(false);
    const down = await fetch(`${baseUrl}/readyz`);
    assert.equal(down.status, 503);

    db.setHealthy(true);
    app.locals.setShuttingDown(true);
    const draining = await fetch(`${baseUrl}/readyz`);
    assert.equal(draining.status, 503);

    const metricsRes = await fetch(`${baseUrl}/metrics`);
    assert.equal(metricsRes.status, 200);
    const text = await metricsRes.text();
    assert.match(text, /taskflow_http_requests_total/);
  });
});

test('CRUD lifecycle for /api/tasks works with validation', async () => {
  const db = createFakeDb();
  await withServer(db, async ({ baseUrl }) => {
    const bad = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(bad.status, 400);

    const create = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Run Gitleaks' }),
    });
    assert.equal(create.status, 201);
    const { task } = await create.json();
    assert.equal(task.title, 'Run Gitleaks');

    const patch = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: true }),
    });
    assert.equal(patch.status, 200);
    const updated = await patch.json();
    assert.equal(updated.task.done, true);

    const list = await fetch(`${baseUrl}/api/tasks`);
    assert.equal((await list.json()).tasks.length, 1);

    const del = await fetch(`${baseUrl}/api/tasks/${task.id}`, { method: 'DELETE' });
    assert.equal(del.status, 204);

    const missing = await fetch(`${baseUrl}/api/tasks/${task.id}`, { method: 'DELETE' });
    assert.equal(missing.status, 404);
  });
});
