import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  APP_ENV: z
    .enum(["local", "staging", "production", "test"])
    .default("local"),

  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  APP_VERSION: z.string().default("1.0.0"),
  GIT_SHA: z.string().default("local-dev"),

  MONGODB_URI: z
    .string()
    .min(1)
    .default("mongodb://127.0.0.1:27017/crunchy_t4_dev"),

  CORS_ORIGIN: z.string().default("*"),

  ERROR_RATE_THRESHOLD_PCT: z.coerce.number().min(0.1).max(100).default(5),
  ERROR_RATE_MIN_REQUESTS: z.coerce.number().int().min(1).default(10),
  ALERT_WEBHOOK_URL: z.string().optional().default(""),

  SIMULATE_UNHEALTHY: z
    .string()
    .transform((v) => v === "true")
    .default("false"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:");
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = Object.freeze(result.data);
