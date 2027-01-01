# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=24-alpine

# Stage 1: Install production dependencies only
FROM node:${NODE_VERSION} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --omit=dev --ignore-scripts; \
    else \
      npm install --omit=dev --ignore-scripts; \
    fi \
    && npm cache clean --force

# Stage 2: Minimal hardened runtime image
FROM node:${NODE_VERSION} AS runtime

ARG APP_VERSION=1.0.0
ARG GIT_SHA=dev

LABEL org.opencontainers.image.title="taskflow-api" \
      org.opencontainers.image.description="Production-style Express + PostgreSQL DevSecOps demo" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}"

ENV NODE_ENV=production \
    PORT=3000 \
    APP_VERSION=${APP_VERSION} \
    GIT_SHA=${GIT_SHA}

WORKDIR /app

# Apply OS security patches and remove unused package managers (npm/corepack/yarn) from runtime image
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm \
              /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm \
              /usr/local/bin/npx \
              /usr/local/bin/corepack \
              /opt/yarn*

# Copy production dependencies and application source owned by non-root user
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public

# Drop privileges
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run node directly as PID 1 so SIGTERM reaches our graceful shutdown handler
CMD ["node", "src/server.js"]
