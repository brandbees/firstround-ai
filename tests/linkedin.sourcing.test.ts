import assert from "node:assert/strict";
import test from "node:test";
import { dailyProfileCap, dailySearchCap } from "../src/lib/linkedin/caps";
import {
  buildPeopleSearchBody,
  isSourcedStatus,
  profileSummaryForFit,
  serializeRun,
} from "../src/lib/linkedin/sourcing";
import { isMaskedName, readProfileIdentity, readSearchPage, readSearchUser } from "../src/lib/unipile/types";

test("search body trims keywords and only keeps allowed degrees", () => {
  assert.deepEqual(buildPeopleSearchBody({ keywords: "  head   of sales " }), {
    keywords: "head of sales",
  });
  assert.deepEqual(buildPeopleSearchBody({ keywords: "closer", networkDistance: [3, 2, 9] }), {
    keywords: "closer",
    network_distance: [3, 2],
  });
});

test("status guard accepts only known sourced statuses", () => {
  assert.equal(isSourcedStatus("kept"), true);
  assert.equal(isSourcedStatus("rejected"), true);
  assert.equal(isSourcedStatus("new"), true);
  assert.equal(isSourcedStatus("archived"), false);
  assert.equal(isSourcedStatus(null), false);
});

test("search page keeps usable rows, falls back to the public identifier for the URL", () => {
  const page = readSearchPage({
    data: [
      { id: "u1", name: "Ayesha Khan", headline: "Sales lead", public_identifier: "ayesha-khan" },
      { id: "u2", first_name: "Bilal", last_name: "Ahmed", profile_url: "https://www.linkedin.com/in/bilal" },
      { name: "No id here" },
      { id: "u3" },
    ],
    cursor: "next-1",
  });
  assert.equal(page.cursor, "next-1");
  assert.equal(page.users.length, 2);
  assert.equal(page.users[0].profileUrl, "https://www.linkedin.com/in/ayesha-khan");
  assert.equal(page.users[1].name, "Bilal Ahmed");
  assert.equal(page.users[1].profileUrl, "https://www.linkedin.com/in/bilal");
});

test("a page without a cursor is the last page", () => {
  assert.equal(readSearchPage({ data: [] }).cursor, null);
  assert.equal(readSearchPage(null).users.length, 0);
});

test("reads a search user location when it arrives as an object", () => {
  const user = readSearchUser({
    id: "u9",
    name: "Hassan",
    profile_url: "https://www.linkedin.com/in/hassan",
    location: { name: "Karachi, Pakistan" },
  });
  assert.ok(user);
  assert.equal(user.location, "Karachi, Pakistan");
});

test("profile summary stays bounded and keeps the fields the scorer needs", () => {
  const summary = profileSummaryForFit({
    name: "Ayesha Khan",
    headline: "Regional Sales Manager",
    about: "x".repeat(2000),
    experience: Array.from({ length: 12 }, (_, index) => ({ title: `Role ${index}` })),
    skills: Array.from({ length: 30 }, (_, index) => `Skill ${index}`),
  });
  const parsed = JSON.parse(summary) as {
    about: string;
    experience: unknown[];
    skills: unknown[];
  };
  assert.ok(summary.length <= 6000);
  assert.equal(parsed.about.length, 500);
  assert.equal(parsed.experience.length, 6);
  assert.equal(parsed.skills.length, 12);
});

test("serializeRun exposes hasMore from the stored cursor", () => {
  const base = {
    id: "run1",
    roleId: "role1",
    accountId: "acc1",
    keywords: "sales",
    pagesFetched: 1,
    resultCount: 10,
    status: "running",
    errorCode: null,
    createdAt: new Date("2026-12-30T10:00:00.000Z"),
  };
  assert.equal(serializeRun({ ...base, cursor: "abc" }).hasMore, true);
  assert.equal(serializeRun({ ...base, cursor: null }).hasMore, false);
});

test("people-search rows use display_name and next_cursor", () => {
  const page = readSearchPage({
    data: [
      {
        id: "ACoAAAYkkV4",
        display_name: "LinkedIn Member",
        profile_url: "https://www.linkedin.com/in/ACoAAAYkkV4",
        location: "Lahore, Punjab, Pakistan",
        headline: "Head of Sales",
      },
    ],
    next_cursor: "d5e03322-96e0-4c13",
  });
  assert.equal(page.cursor, "d5e03322-96e0-4c13");
  assert.equal(page.users.length, 1);
  assert.equal(page.users[0].name, "LinkedIn Member");
  assert.equal(page.users[0].location, "Lahore, Punjab, Pakistan");
});

test("profile summary reads sections nested under specifics", () => {
  const summary = profileSummaryForFit({
    display_name: "Ayesha Khan",
    description: "Head of Sales",
    specifics: { experience: [{ title: "Closer" }], skills: ["Negotiation"] },
  });
  const parsed = JSON.parse(summary) as {
    name: string;
    headline: string;
    experience: unknown[];
    skills: unknown[];
  };
  assert.equal(parsed.name, "Ayesha Khan");
  assert.equal(parsed.headline, "Head of Sales");
  assert.equal(parsed.experience.length, 1);
  assert.equal(parsed.skills.length, 1);
});

test("masked search names are detected", () => {
  assert.equal(isMaskedName("LinkedIn Member"), true);
  assert.equal(isMaskedName(" linkedin member "), true);
  assert.equal(isMaskedName(""), true);
  assert.equal(isMaskedName("Rubama khan"), false);
});

test("profile identity comes from the full profile, not the search row", () => {
  const identity = readProfileIdentity({
    display_name: "Rubama khan",
    first_name: "Rubama",
    last_name: "khan",
    description: "Customer support representative",
    public_identifier: "rubama-khan-a55673274",
    location: "Lahore, Pakistan",
  });
  assert.equal(identity.name, "Rubama khan");
  assert.equal(identity.headline, "Customer support representative");
  assert.equal(identity.publicIdentifier, "rubama-khan-a55673274");
  assert.equal(identity.location, "Lahore, Pakistan");
});

test("daily caps default low and honour env overrides", () => {
  const profileBefore = process.env.LINKEDIN_DAILY_PROFILE_CAP;
  const searchBefore = process.env.LINKEDIN_DAILY_SEARCH_CAP;
  delete process.env.LINKEDIN_DAILY_PROFILE_CAP;
  delete process.env.LINKEDIN_DAILY_SEARCH_CAP;

  assert.equal(dailyProfileCap(), 20);
  assert.equal(dailySearchCap(), 50);

  process.env.LINKEDIN_DAILY_PROFILE_CAP = "7";
  assert.equal(dailyProfileCap(), 7);

  process.env.LINKEDIN_DAILY_PROFILE_CAP = "not-a-number";
  assert.equal(dailyProfileCap(), 20);

  if (profileBefore === undefined) delete process.env.LINKEDIN_DAILY_PROFILE_CAP;
  else process.env.LINKEDIN_DAILY_PROFILE_CAP = profileBefore;
  if (searchBefore === undefined) delete process.env.LINKEDIN_DAILY_SEARCH_CAP;
  else process.env.LINKEDIN_DAILY_SEARCH_CAP = searchBefore;
});
