import assert from "node:assert/strict";
import test from "node:test";
import { toHttpError, UnipileError, UnipileNotConfiguredError } from "../src/lib/unipile/errors";

function error(status: number, type: string) {
  return new UnipileError({ status, type });
}

test("Unipile rate limit maps to 429 with a retry window", () => {
  const mapped = toHttpError(new UnipileError({ status: 429, type: "api/too_many_requests", retryAfter: 18 }));
  assert.equal(mapped.status, 429);
  assert.equal(mapped.body.retryAfter, 18);
  assert.equal(mapped.body.code, "api/too_many_requests");
});

test("provider rate limit maps to 429 and says it is paused", () => {
  const mapped = toHttpError(error(429, "provider/too_many_requests"));
  assert.equal(mapped.status, 429);
  assert.match(mapped.body.error, /paused/i);
});

test("auth failures ask for a reconnect", () => {
  assert.equal(toHttpError(error(401, "provider/invalid_authorization")).status, 409);
  assert.equal(toHttpError(error(401, "provider/invalid_credentials")).status, 409);
});

test("linking edge cases keep their own status codes", () => {
  assert.equal(toHttpError(error(403, "api/already_exists")).status, 409);
  assert.equal(toHttpError(error(409, "api/account_limit_reached")).status, 409);
  assert.equal(toHttpError(error(403, "api/account_restricted")).status, 403);
  assert.equal(toHttpError(error(400, "api/invalid_parameters")).status, 400);
});

test("inactive Unipile subscription gets its own 503 code", () => {
  const mapped = toHttpError(error(403, "api/inactive_subscription"));
  assert.equal(mapped.status, 503);
  assert.equal(mapped.body.code, "api/inactive_subscription");
  assert.match(mapped.body.error, /subscription/i);
});

test("unknown and missing configuration fail closed as 502/503", () => {
  assert.equal(toHttpError(error(500, "api/internal_error")).status, 502);
  assert.equal(toHttpError(new Error("boom")).status, 502);
  assert.equal(toHttpError(new UnipileNotConfiguredError()).status, 503);
});

test("transient classification excludes provider throttling", () => {
  assert.equal(error(429, "api/too_many_requests").isTransient, true);
  assert.equal(error(502, "api/proxy_error").isTransient, true);
  assert.equal(error(429, "provider/too_many_requests").isTransient, false);
  assert.equal(error(400, "api/invalid_parameters").isTransient, false);
});
