import assert from "node:assert/strict";
import test from "node:test";
import { mapVendorStatus, readAccount, readWebhookEvent } from "../src/lib/unipile/types";

test("reads a Unipile account and its product statuses", () => {
  const account = readAccount({
    object: "Account",
    id: "acc_123",
    name: "Hassan (LinkedIn)",
    status: "running",
    is_locked: false,
    user_id: "urn:li:member:1",
    metadata: {
      products_connection_status: { classic: "running", recruiter: "disconnected" },
    },
  });
  assert.ok(account);
  assert.equal(account.id, "acc_123");
  assert.equal(account.name, "Hassan (LinkedIn)");
  assert.equal(account.status, "running");
  assert.equal(account.isLocked, false);
  assert.deepEqual(account.products, { classic: "running", recruiter: "disconnected" });
});

test("ignores payloads without an acc_ id", () => {
  assert.equal(readAccount({ id: "we_123", name: "nope" }), null);
  assert.equal(readAccount(null), null);
  assert.equal(readAccount("acc_123"), null);
});

test("tolerates a missing metadata block", () => {
  const account = readAccount({ id: "acc_9", name: "No metadata", status: "errored" });
  assert.ok(account);
  assert.equal(account.products, null);
  assert.equal(account.isLocked, false);
});

test("maps vendor statuses onto local ones", () => {
  assert.equal(mapVendorStatus("running"), "running");
  assert.equal(mapVendorStatus("DISCONNECTED"), "disconnected");
  assert.equal(mapVendorStatus("partial"), "partial");
  assert.equal(mapVendorStatus(null), "pending");
  assert.equal(mapVendorStatus("something-new"), "errored");
});

test("reads the event envelope and finds state in the payload", () => {
  const event = readWebhookEvent({
    id: "evt_abc",
    type: "account.add",
    account_id: "acc_123",
    account_name: "Hassan",
    payload: { state: "nonce-1" },
  });
  assert.ok(event);
  assert.equal(event.id, "evt_abc");
  assert.equal(event.type, "account.add");
  assert.equal(event.accountId, "acc_123");
  assert.equal(event.state, "nonce-1");
});

test("rejects an envelope without id or type", () => {
  assert.equal(readWebhookEvent({ type: "account.add" }), null);
  assert.equal(readWebhookEvent({ id: "evt_1" }), null);
  assert.equal(readWebhookEvent({}), null);
});
