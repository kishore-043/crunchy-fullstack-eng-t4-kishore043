import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: "crunchy-t4-backend",
    env: process.env.APP_ENV || "local",
    sha: process.env.GIT_SHA || "local-dev",
  },
});
