import assert from "node:assert/strict";
import test from "node:test";
import {
  computeSignature,
  parseSignatureHeader,
  verifySignature,
} from "../src/lib/unipile/webhooks";

const SECRET = "whsec_test_123";
const BODY_TEXT = '{"id":"evt_1","type":"account.add","account_id":"acc_1","payload":{}}';
const NOW = 1_800_000_000;

function headerFor(body: Buffer, timestamp = NOW, secret = SECRET) {
  return `t=${timestamp},v0=${computeSignature(secret, String(timestamp), body)}`;
}

test("accepts a correctly signed payload", () => {
  const body = Buffer.from(BODY_TEXT, "utf8");
  const result = verifySignature({ rawBody: body, header: headerFor(body), secret: SECRET, nowSeconds: NOW });
  assert.deepEqual(result, { ok: true, reason: null });
});

test("rejects a tampered body", () => {
  const body = Buffer.from(BODY_TEXT, "utf8");
  const header = headerFor(body);
  const tampered = Buffer.from(BODY_TEXT.replace("acc_1", "acc_2"), "utf8");
  const result = verifySignature({ rawBody: tampered, header, secret: SECRET, nowSeconds: NOW });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "bad_signature");
});

test("re-ordered JSON keys change the bytes and fail verification", () => {
  const body = Buffer.from(BODY_TEXT, "utf8");
  const header = headerFor(body);
  const reordered = Buffer.from('{"type":"account.add","id":"evt_1","account_id":"acc_1","payload":{}}', "utf8");
  const result = verifySignature({ rawBody: reordered, header, secret: SECRET, nowSeconds: NOW });
  assert.equal(result.ok, false);
});

test("rejects a stale timestamp", () => {
  const body = Buffer.from(BODY_TEXT, "utf8");
  const header = headerFor(body, NOW - 301);
  const result = verifySignature({ rawBody: body, header, secret: SECRET, nowSeconds: NOW });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "stale_timestamp");
});

test("rejects a missing or malformed header and a missing secret", () => {
  const body = Buffer.from(BODY_TEXT, "utf8");
  assert.equal(verifySignature({ rawBody: body, header: null, secret: SECRET, nowSeconds: NOW }).ok, false);
  assert.equal(verifySignature({ rawBody: body, header: "v0=abc", secret: SECRET, nowSeconds: NOW }).ok, false);
  assert.equal(verifySignature({ rawBody: body, header: "t=abc,v0=zz", secret: SECRET, nowSeconds: NOW }).ok, false);
  const result = verifySignature({ rawBody: body, header: headerFor(body), secret: null, nowSeconds: NOW });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "missing_secret");
});

test("parses extra keys and whitespace in the header", () => {
  const parsed = parseSignatureHeader(" t=123 , v0=abc , v1=ignore ");
  assert.deepEqual(parsed, { timestamp: "123", signature: "abc" });
});
