# Stage 1: Install production-only dependencies
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: Minimal hardened production runtime (Budget: < 200 MB)
FROM node:22-alpine AS runner
WORKDIR /app

ARG APP_VERSION=1.0.0
ARG GIT_SHA=local-dev

ENV NODE_ENV=production \
    PORT=5000 \
    APP_VERSION=${APP_VERSION} \
    GIT_SHA=${GIT_SHA}

# Copy only production dependencies and application source (never .env or tests)
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src

USER node
EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
