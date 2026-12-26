import test from "node:test";
import assert from "node:assert/strict";
import { getApiBaseUrl } from "../src/api.js";

test("getApiBaseUrl strips trailing slashes and defaults cleanly", () => {
  assert.equal(getApiBaseUrl({}), "");
  assert.equal(
    getApiBaseUrl({ VITE_API_BASE_URL: "https://staging.example.com/" }),
    "https://staging.example.com"
  );
});
