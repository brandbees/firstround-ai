import assert from "node:assert/strict";
import test from "node:test";
import { appBaseUrl, appUrl } from "../src/lib/app-url";

function withAppUrl(value: string | undefined, run: () => void) {
  const previous = process.env.APP_URL;
  if (value === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = value;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previous;
  }
}

test("appBaseUrl trims a trailing slash and keeps the origin", () => {
  withAppUrl("https://staging.example.com/", () => {
    assert.equal(appBaseUrl(), "https://staging.example.com");
    assert.equal(appUrl("/settings/linkedin").toString(), "https://staging.example.com/settings/linkedin");
  });
});

test("appUrl rejects paths that leave the app", () => {
  assert.throws(() => appUrl("//evil.example.com"));
  assert.throws(() => appUrl("settings"));
  assert.throws(() => appUrl("/a\\b"));
});

test("appBaseUrl rejects non-http protocols", () => {
  withAppUrl("ftp://example.com", () => {
    assert.throws(() => appBaseUrl());
  });
});
