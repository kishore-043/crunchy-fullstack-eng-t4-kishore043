import express from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

import { env } from "./config/env.js";
import { isDBReady } from "./config/db.js";
import { logger } from "./logger.js";
import { metrics } from "./utils/metrics.js";
import { AppError } from "./utils/AppError.js";
import { errorHandler } from "./middleware/error-handler.js";
import itemRoutes from "./modules/items/item.routes.js";

let forcedUnhealthy = env.SIMULATE_UNHEALTHY;

export function setForcedUnhealthy(flag) {
  forcedUnhealthy = Boolean(flag);
}

const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(","),
  })
);

app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const requestId = randomUUID();
      res.setHeader("X-Request-ID", requestId);
      return requestId;
    },
  })
);

// Metrics & error-rate monitoring middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    metrics.recordRequest({
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
});

app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    service: "crunchy-t4-backend",
    environment: env.APP_ENV,
    version: env.APP_VERSION,
    gitSha: env.GIT_SHA,
  });
});

// Liveness health check — Render / Docker restarts unhealthy containers when this returns 503
app.get("/health", (req, res) => {
  if (forcedUnhealthy) {
    return res.status(503).json({
      success: false,
      status: "unhealthy",
      reason: "SIMULATE_UNHEALTHY is active",
      environment: env.APP_ENV,
      gitSha: env.GIT_SHA,
    });
  }

  return res.status(200).json({
    success: true,
    status: "healthy",
    uptimeSeconds: Math.floor(process.uptime()),
    environment: env.APP_ENV,
    version: env.APP_VERSION,
    gitSha: env.GIT_SHA,
  });
});

// Readiness probe — checks database connectivity before accepting traffic
app.get("/ready", (req, res) => {
  const dbReady = isDBReady();
  if (!dbReady || forcedUnhealthy) {
    return res.status(503).json({
      success: false,
      status: "not_ready",
      checks: {
        database: dbReady ? "connected" : "disconnected",
        container: forcedUnhealthy ? "unhealthy" : "healthy",
      },
    });
  }

  return res.status(200).json({
    success: true,
    status: "ready",
    checks: {
      database: "connected",
      container: "healthy",
    },
  });
});

// Observability & error-rate metrics endpoint
app.get("/metrics", (req, res) => {
  res.status(200).json({
    success: true,
    data: metrics.getSnapshot(),
  });
});

// Feature API
app.use("/api/v1/items", itemRoutes);

// 404 fallback
app.use((req, res, next) => {
  next(new AppError(`Cannot ${req.method} ${req.originalUrl}`, 404, "NOT_FOUND"));
});

app.use(errorHandler);

export default app;
