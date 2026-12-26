import test, { describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";
import { initTestDB, closeTestDB, cleanCollections } from "./test-helper.js";

describe("Items CRUD API", () => {
  before(async () => {
    await initTestDB();
  });

  after(async () => {
    await closeTestDB();
  });

  beforeEach(async () => {
    await cleanCollections();
  });

  test("Creates, lists, updates, and deletes an item", async () => {
    const createRes = await request(app)
      .post("/api/v1/items")
      .send({ title: "Verify staging rollout" });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.title, "Verify staging rollout");
    const id = createRes.body.data._id;

    const listRes = await request(app).get("/api/v1/items");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);

    const patchRes = await request(app)
      .patch(`/api/v1/items/${id}`)
      .send({ status: "done" });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.status, "done");

    const delRes = await request(app).delete(`/api/v1/items/${id}`);
    assert.equal(delRes.status, 204);
  });

  test("Rejects invalid payload with 400 VALIDATION_ERROR", async () => {
    const res = await request(app)
      .post("/api/v1/items")
      .send({ title: "a", unexpectedField: true });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });
});
