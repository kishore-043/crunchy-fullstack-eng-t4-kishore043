import { env } from "../config/env.js";
import { logger } from "../logger.js";

class MetricsTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.startedAt = Date.now();
    this.totalRequests = 0;
    this.serverErrors5xx = 0;
    this.clientErrors4xx = 0;
    this.totalLatencyMs = 0;
    this.lastAlertSentAt = 0;
    this.alertsTriggered = 0;
  }

  recordRequest({ statusCode, durationMs }) {
    this.totalRequests += 1;
    this.totalLatencyMs += durationMs;

    if (statusCode >= 500) {
      this.serverErrors5xx += 1;
      void this.evaluateAlertThreshold();
    } else if (statusCode >= 400) {
      this.clientErrors4xx += 1;
    }
  }

  getErrorRatePct() {
    if (this.totalRequests === 0) return 0;
    return Number(((this.serverErrors5xx / this.totalRequests) * 100).toFixed(2));
  }

  getSnapshot() {
    const avgLatencyMs =
      this.totalRequests === 0
        ? 0
        : Number((this.totalLatencyMs / this.totalRequests).toFixed(2));

    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      environment: env.APP_ENV,
      version: env.APP_VERSION,
      gitSha: env.GIT_SHA,
      totalRequests: this.totalRequests,
      clientErrors4xx: this.clientErrors4xx,
      serverErrors5xx: this.serverErrors5xx,
      errorRatePct: this.getErrorRatePct(),
      errorRateThresholdPct: env.ERROR_RATE_THRESHOLD_PCT,
      avgLatencyMs,
      alertsTriggered: this.alertsTriggered,
    };
  }

  async evaluateAlertThreshold() {
    const errorRate = this.getErrorRatePct();
    if (
      this.totalRequests < env.ERROR_RATE_MIN_REQUESTS ||
      errorRate < env.ERROR_RATE_THRESHOLD_PCT
    ) {
      return false;
    }

    // 5-minute cooldown between alerts to prevent alert storms
    const cooldownMs = 5 * 60 * 1000;
    if (Date.now() - this.lastAlertSentAt < cooldownMs) {
      return false;
    }

    this.lastAlertSentAt = Date.now();
    this.alertsTriggered += 1;

    const alertPayload = {
      text: `[ALERT] High 5xx Error Rate on ${env.APP_ENV} (${errorRate}% >= ${env.ERROR_RATE_THRESHOLD_PCT}%)`,
      environment: env.APP_ENV,
      gitSha: env.GIT_SHA,
      errorRatePct: errorRate,
      serverErrors5xx: this.serverErrors5xx,
      totalRequests: this.totalRequests,
      timestamp: new Date().toISOString(),
    };

    logger.error(alertPayload, "ALERT: 5xx error rate threshold breached");

    if (env.ALERT_WEBHOOK_URL) {
      try {
        await fetch(env.ALERT_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(alertPayload),
        });
      } catch (err) {
        logger.error({ err }, "Failed to dispatch error-rate alert webhook");
      }
    }

    return true;
  }
}

export const metrics = new MetricsTracker();
