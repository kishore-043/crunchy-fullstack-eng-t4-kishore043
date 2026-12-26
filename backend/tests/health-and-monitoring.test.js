import test, { describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app, { setForcedUnhealthy } from "../src/app.js";
import { metrics } from "../src/utils/metrics.js";
import { initTestDB, closeTestDB } from "./test-helper.js";

describe("Health Checks, Readiness & Error-Rate Monitoring", () => {
  before(async () => {
    await initTestDB();
  });

  after(async () => {
    setForcedUnhealthy(false);
    await closeTestDB();
  });

  beforeEach(() => {
    setForcedUnhealthy(false);
    metrics.reset();
  });

  test("GET /health and /ready return 200 when container and DB are healthy", async () => {
    const healthRes = await request(app).get("/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.status, "healthy");

    const readyRes = await request(app).get("/ready");
    assert.equal(readyRes.status, 200);
    assert.equal(readyRes.body.status, "ready");
    assert.equal(readyRes.body.checks.database, "connected");
  });

  test("GET /health and /ready return 503 when container is marked unhealthy", async () => {
    setForcedUnhealthy(true);

    const healthRes = await request(app).get("/health");
    assert.equal(healthRes.status, 503);
    assert.equal(healthRes.body.status, "unhealthy");

    const readyRes = await request(app).get("/ready");
    assert.equal(readyRes.status, 503);
    assert.equal(readyRes.body.status, "not_ready");
  });

  test("GET /metrics tracks error rate and triggers alert when 5xx threshold is breached", async () => {
    // 9 healthy requests (200) + 1 server error (503) = 10 requests, 10% error rate (>= 5%)
    for (let i = 0; i < 9; i++) {
      await request(app).get("/health");
    }

    setForcedUnhealthy(true);
    await request(app).get("/health"); // returns 503 -> triggers alert evaluation

    const metricsRes = await request(app).get("/metrics");
    assert.equal(metricsRes.status, 200);
    assert.equal(metricsRes.body.data.totalRequests, 10);
    assert.equal(metricsRes.body.data.serverErrors5xx, 1);
    assert.equal(metricsRes.body.data.errorRatePct, 10);
    assert.equal(metricsRes.body.data.alertsTriggered, 1);
  });
});
