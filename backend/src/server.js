import app from "./app.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./logger.js";

async function startServer() {
  try {
    await connectDB();

    const server = app.listen(env.PORT, "0.0.0.0", () => {
      logger.info(
        {
          port: env.PORT,
          appEnv: env.APP_ENV,
          version: env.APP_VERSION,
          gitSha: env.GIT_SHA,
        },
        `Backend listening on port ${env.PORT}`
      );
    });

    const shutdown = async (signal) => {
      logger.info({ signal }, "Graceful shutdown initiated");
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });

      setTimeout(() => {
        logger.fatal("Forced exit after shutdown timeout");
        process.exit(1);
      }, 10000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (err) {
    logger.fatal({ err }, "Failed to start server");
    process.exit(1);
  }
}

startServer();
