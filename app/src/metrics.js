import client from 'prom-client';

export function createMetrics() {
  const register = new client.Registry();
  register.setDefaultLabels({ app: 'taskflow-api' });

  client.collectDefaultMetrics({ register, prefix: 'taskflow_' });

  const httpRequestsTotal = new client.Counter({
    name: 'taskflow_http_requests_total',
    help: 'Total number of HTTP requests handled',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
  });

  const httpRequestDurationSeconds = new client.Histogram({
    name: 'taskflow_http_request_duration_seconds',
    help: 'HTTP request latency in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
  });

  const dbConnected = new client.Gauge({
    name: 'taskflow_db_connected',
    help: 'Whether PostgreSQL is currently reachable (1 = up, 0 = down)',
    registers: [register],
  });

  const tasksCreatedTotal = new client.Counter({
    name: 'taskflow_tasks_created_total',
    help: 'Total number of tasks created',
    registers: [register],
  });

  return {
    register,
    httpRequestsTotal,
    httpRequestDurationSeconds,
    dbConnected,
    tasksCreatedTotal,
  };
}
