import pino from 'pino';

export function createLogger(config) {
  return pino({
    level: config.logLevel,
    base: {
      service: 'taskflow-api',
      env: config.nodeEnv,
      version: config.appVersion,
      sha: config.gitSha,
    },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'db.password'],
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}
