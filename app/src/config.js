/**
 * Centralized 12-factor environment configuration.
 * Keeps defaults safe for local runs and validates critical inputs early.
 */
export function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${env.PORT}`);
  }

  const nodeEnv = env.NODE_ENV ?? 'development';
  const dbSsl = env.DB_SSL === 'true';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    logLevel: env.LOG_LEVEL ?? (nodeEnv === 'test' ? 'silent' : 'info'),
    appVersion: env.APP_VERSION ?? '1.0.0',
    gitSha: env.GIT_SHA ?? 'dev',
    shutdownTimeoutMs: Number(env.SHUTDOWN_TIMEOUT_MS ?? 10000),
    db: {
      connectionString: env.DATABASE_URL ?? undefined,
      host: env.DB_HOST ?? 'localhost',
      port: Number(env.DB_PORT ?? 5432),
      database: env.DB_NAME ?? 'taskflow',
      user: env.DB_USER ?? 'taskflow',
      password: env.DB_PASSWORD ?? '',
      ssl: dbSsl ? { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : false,
      max: Number(env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: Number(env.DB_IDLE_TIMEOUT_MS ?? 30000),
      connectionTimeoutMillis: Number(env.DB_CONNECT_TIMEOUT_MS ?? 5000),
    },
  };
}
