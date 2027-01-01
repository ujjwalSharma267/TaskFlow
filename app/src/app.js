import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ config, logger, metrics, db }) {
  const app = express();
  const state = { isShuttingDown: false };

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginEmbedderPolicy: true,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
        },
      },
    })
  );
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (
      req.path.startsWith('/api/') ||
      req.path === '/healthz' ||
      req.path === '/readyz' ||
      req.path === '/metrics'
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // Request ID, structured access logs, and Prometheus metrics
  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id');
    const requestId =
      incomingId && /^[a-zA-Z0-9._-]{1,64}$/.test(incomingId)
        ? incomingId
        : crypto.randomUUID();
    req.id = requestId;
    res.setHeader('x-request-id', requestId);

    const endTimer = metrics.httpRequestDurationSeconds.startTimer();
    res.on('finish', () => {
      const route = req.route?.path
        ? `${req.baseUrl || ''}${req.route.path}`
        : req.path.startsWith('/api/')
          ? '/api/unmatched'
          : req.path;
      const labels = {
        method: req.method,
        route,
        status_code: String(res.statusCode),
      };
      metrics.httpRequestsTotal.inc(labels);
      endTimer(labels);

      if (req.path !== '/healthz' && req.path !== '/metrics') {
        logger.info(
          {
            requestId,
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
          },
          'http_request'
        );
      }
    });

    next();
  });

  // Liveness probe: process is alive and not stuck
  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Readiness probe: ready to receive traffic (not shutting down + DB reachable)
  app.get('/readyz', async (_req, res) => {
    if (state.isShuttingDown) {
      metrics.dbConnected.set(0);
      res.status(503).json({ status: 'shutting_down' });
      return;
    }

    try {
      await db.ping();
      metrics.dbConnected.set(1);
      res.status(200).json({ status: 'ready', db: 'connected' });
    } catch (err) {
      metrics.dbConnected.set(0);
      logger.warn({ err }, 'Readiness check failed');
      res.status(503).json({ status: 'not_ready', db: 'disconnected' });
    }
  });

  // Prometheus scrape endpoint
  app.get('/metrics', async (_req, res) => {
    res.setHeader('Content-Type', metrics.register.contentType);
    res.end(await metrics.register.metrics());
  });

  // Build metadata endpoint (useful to verify rolling updates & GitOps deploys)
  app.get('/api/info', (_req, res) => {
    res.json({
      service: 'taskflow-api',
      version: config.appVersion,
      gitSha: config.gitSha,
      environment: config.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // CRUD API for tasks
  app.get('/api/tasks', async (_req, res, next) => {
    try {
      const tasks = await db.listTasks();
      res.json({ tasks });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/tasks', async (req, res, next) => {
    try {
      const rawTitle = req.body?.title;
      const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
      if (!title || title.length > 160) {
        res.status(400).json({ error: 'title must be a non-empty string (max 160 chars)' });
        return;
      }
      const task = await db.createTask(title);
      metrics.tasksCreatedTotal.inc();
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'invalid task id' });
        return;
      }

      const patch = {};
      if (req.body?.title !== undefined) {
        const trimmed = typeof req.body.title === 'string' ? req.body.title.trim() : '';
        if (!trimmed || trimmed.length > 160) {
          res.status(400).json({ error: 'title must be a non-empty string (max 160 chars)' });
          return;
        }
        patch.title = trimmed;
      }
      if (req.body?.done !== undefined) {
        if (typeof req.body.done !== 'boolean') {
          res.status(400).json({ error: 'done must be a boolean' });
          return;
        }
        patch.done = req.body.done;
      }

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ error: 'no valid fields to update' });
        return;
      }

      const task = await db.updateTask(id, patch);
      if (!task) {
        res.status(404).json({ error: 'task not found' });
        return;
      }
      res.json({ task });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'invalid task id' });
        return;
      }
      const deleted = await db.deleteTask(id);
      if (!deleted) {
        res.status(404).json({ error: 'task not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  // Static lightweight web UI
  const publicDir = path.resolve(__dirname, '../public');
  app.use(express.static(publicDir));

  // API 404 handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not found' });
  });

  // Centralized error handler (never leaks stack traces in production)
  app.use((err, req, res, _next) => {
    logger.error({ err, requestId: req.id }, 'Unhandled request error');
    res.status(500).json({
      error: 'internal_server_error',
      requestId: req.id,
    });
  });

  app.locals.setShuttingDown = (value) => {
    state.isShuttingDown = value;
  };

  return app;
}
