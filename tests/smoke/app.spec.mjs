// T2 smoke: every tab loads in light and dark, phone and desktop, with zero page errors and zero console errors,
// against a fake in-memory database. Outside network is blocked except the pinned script and font CDNs.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { leagueFixture } from "./fixture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FAKE_SHIM = fs.readFileSync(path.join(HERE, "fake-shim.js"), "utf8");
const ALLOWED = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
// Requests the tests block on purpose show up as "Failed to load resource" console errors. Only those are ignored:
// a failed load from the local server (a missing script, icon or data file) still fails the test.
const isLocal = u => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u || "");
const blockedNoise = m => /Failed to load resource/.test(m.text()) && !isLocal((m.location() || {}).url);
// Outside images (team logos, headshots) get a blank 1x1 PNG instead of an error, as they would load on the live site;
// otherwise image error handlers run that never run for real users. Other outside requests are refused.
const BLANK_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const outside = route => (route.request().resourceType() === "image"
  ? route.fulfill({ contentType: "image/png", body: BLANK_PNG })
  : route.abort("blockedbyclient"));
// a fixed moment inside the fixture's week (Wed Dec 9 2026, 11 AM in Boise), so date-driven UI doesn't drift
const NOW = new Date("2026-12-09T18:00:00Z");
const PROTECTED = /^(league|games|pstats|players|heads|bios|news|mm|sync)\//;

const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const TABS = ["home", "lineups", "standings", "players", "recruits", "trophies", "madness", "setup"];

async function openApp(page, { theme, hash = "", search = "", fixture = leagueFixture() }) {
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e && e.stack || e).slice(0, 400)));
  page.on("console", m => { if (m.type() === "error" && !blockedNoise(m)) errors.push("console.error: " + m.text().slice(0, 400)); });
  await page.context().route("**/*", route => {
    const u = route.request().url();
    if (/\/shim\.js(\?|$)/.test(new URL(u).pathname + new URL(u).search) && /^https?:\/\/127\.0\.0\.1/.test(u)) return route.fulfill({ contentType: "text/javascript", body: FAKE_SHIM });
    return ALLOWED.test(u) ? route.continue() : outside(route);
  });
  await page.addInitScript(([fx, th]) => {
    window.__FCBB_FIXTURE = fx;
    try { localStorage.setItem("fcbb-theme", th); } catch (e) { }
  }, [fixture, theme]);
  await page.clock.setFixedTime(NOW);
  await page.goto("/" + search + (hash ? "#" + hash : ""));
  await page.waitForSelector("header.top", { timeout: 20_000 });
  // the fake database must be the one in use; otherwise a passing run would prove nothing
  expect(await page.evaluate(() => Array.isArray(window.__writes))).toBe(true);
  await expect(page.locator("header.top")).not.toContainText("Loading", { timeout: 10_000 });
  await page.waitForTimeout(1500);
  return errors;
}

async function protectedWrites(page) {
  return (await page.evaluate(() => window.__writes || [])).filter(w => PROTECTED.test(w.path));
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const theme of ["light", "dark"]) {
    test.describe(`${vpName} ${theme}`, () => {
      test.use({ viewport });
      for (const tab of TABS) {
        test(`tab ${tab} loads cleanly`, async ({ page }) => {
          const errors = await openApp(page, { theme, hash: tab });
          await expect(page.locator("main.wrap")).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme") || "light")).toBe(theme);
          expect(errors).toEqual([]);
          expect(await protectedWrites(page)).toEqual([]);
        });
      }
      test("team card opens from a link", async ({ page }) => {
        const errors = await openApp(page, { theme, search: "?team=Duke" });
        await expect(page.locator('.pcard[role="dialog"]')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(1000);
        expect(errors).toEqual([]);
        expect(await protectedWrites(page)).toEqual([]);
      });
      test("player card opens from a link", async ({ page }) => {
        const errors = await openApp(page, { theme, search: "?p=" + encodeURIComponent("Test Guard One") + "&t=Duke" });
        await expect(page.locator('.pcard[role="dialog"]')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(1000);
        expect(errors).toEqual([]);
        expect(await protectedWrites(page)).toEqual([]);
      });
      test("game sheet opens over a team card (ESPN blocked: it says so, no errors)", async ({ page }) => {
        const errors = await openApp(page, { theme, search: "?team=Duke" });
        await expect(page.locator('.pcard[role="dialog"]')).toBeVisible({ timeout: 10_000 });
        await page.evaluate(() => window.dispatchEvent(new CustomEvent("cbb-game", { detail: { id: "401000001" } })));
        await expect(page.locator('.gs[role="dialog"]')).toBeVisible({ timeout: 10_000 });
        await page.keyboard.press("Escape");
        await expect(page.locator(".gs")).toHaveCount(0);
        await expect(page.locator('.pcard[role="dialog"]')).toBeVisible(); // Escape closes the sheet, not the card under it
        expect(errors).toEqual([]);
        expect(await protectedWrites(page)).toEqual([]);
      });
    });
  }
}

test("a manager's page never writes league data on load", async ({ page }) => {
  await openApp(page, { theme: "light" });
  await page.waitForTimeout(3000);
  expect(await protectedWrites(page)).toEqual([]);
});

test("the Gamecast pill counts league games only", async ({ page }) => {
  // The live feed carries league games (r: 1) and other Power games (r: 0). The pill said "3 live" with no league game on.
  await page.setViewportSize(VIEWPORTS.desktop);
  const fixture = leagueFixture();
  const lg = (id, r, fin) => ({ id, r, date: "2026-12-09", detail: "10:00 - 1st", final: !!fin, teams: [{ team: "Team A", total: 20, players: [] }, { team: "Team B", total: 18, players: [] }] });
  fixture.docs["sync/live"] = { at: NOW.getTime(), games: { g1: lg("g1", 1), g2: lg("g2", 0), g3: lg("g3", 0), g4: lg("g4", 1, true) } };
  const errors = await openApp(page, { theme: "light", fixture });
  await expect(page.locator(".gcp em")).toHaveText("1 live");
  expect(errors).toEqual([]);
});

test.describe("gamecast", () => {
  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    test(`gamecast.html loads on ${vpName}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const errors = [];
      page.on("pageerror", e => errors.push("pageerror: " + String(e).slice(0, 400)));
      page.on("console", m => { if (m.type() === "error" && !blockedNoise(m)) errors.push("console.error: " + m.text().slice(0, 400)); });
      await page.context().route("**/*", route => (ALLOWED.test(route.request().url()) ? route.continue() : outside(route)));
      await page.clock.setFixedTime(NOW);
      await page.goto("/gamecast.html");
      await page.waitForTimeout(2500);
      expect(errors).toEqual([]);
    });
  }
  test("gamecast survives a missing conference logo", async ({ page }) => {
    // The ticker's conference logo is in the page before the script that defines its fallback; a failed load used to throw.
    const errors = [];
    page.on("pageerror", e => errors.push("pageerror: " + String(e).slice(0, 400)));
    await page.context().route("**/*", route => {
      const u = route.request().url();
      if (/\/teamlogos\/ncaa_conf\//.test(u)) return route.fulfill({ status: 404, body: "" });
      return ALLOWED.test(u) ? route.continue() : outside(route);
    });
    await page.clock.setFixedTime(NOW);
    await page.goto("/gamecast.html");
    await page.waitForTimeout(2500);
    expect(errors).toEqual([]);
  });
});

/** a member's own lookup row (access/who_<SHA-256 of the address>) */
const whoKey = e => "access/who_" + createHash("sha256").update(e).digest("hex");

test.describe("members list (commissioner only)", () => {
  test("the commissioner adds addresses and saves only the members doc", async ({ page }) => {
    const errors = await openApp(page, { theme: "light", hash: "setup", fixture: leagueFixture({ owner: true }) });
    const card = page.locator(".st-card", { has: page.locator("h3", { hasText: /^Members$/ }) });
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card).toContainText("No members list yet");
    await expect(page.locator("#mb-save")).toBeDisabled();
    await page.fill("#mb-owner", " Owner@Example.test ");
    await page.fill("#mb-email-0", "first@example.test");
    await page.selectOption("#mb-mgr-0", "mw");
    await card.getByRole("button", { name: "+ Add an address" }).click();
    await page.fill("#mb-email-1", "FIRST@example.test");
    await page.selectOption("#mb-mgr-1", "sv");
    await expect(card.locator(".msg.bad")).toContainText("repeats");
    await expect(page.locator("#mb-save")).toBeDisabled();
    await page.fill("#mb-email-1", "second@example.test");
    await expect(page.locator("#mb-save")).toBeEnabled();
    await page.click("#mb-save");
    await expect(card.locator(".msg.ok")).toContainText("Saved");
    const doc = await page.evaluate(() => window.claude.use("db").then(db => db.doc("access/roster").get()).then(s => s.data()));
    expect(doc.owner).toBe("owner@example.test");
    expect(doc.members).toEqual({ "first@example.test": "mw", "second@example.test": "sv" });
    const writes = await page.evaluate(() => window.__writes || []);
    expect(writes.filter(w => !/^log\//.test(w.path)).map(w => w.path)).toEqual(["access/roster", whoKey("first@example.test"), whoKey("second@example.test")]);
    const row = await page.evaluate(k => window.claude.use("db").then(db => db.doc(k).get()).then(s => s.data()), whoKey("first@example.test"));
    expect(Object.keys(row).sort()).toEqual(["at", "id"]); // only the manager id, never the address
    expect(row.id).toBe("mw");
    expect(errors).toEqual([]);
  });

  test("an existing list loads into the editor", async ({ page }) => {
    const fixture = leagueFixture({ owner: true });
    fixture.docs["access/roster"] = { owner: "owner@example.test", members: { "first@example.test": "mw", "third@example.test": "pw" } };
    const errors = await openApp(page, { theme: "dark", hash: "setup", fixture });
    await expect(page.locator("#mb-owner")).toHaveValue("owner@example.test", { timeout: 10_000 });
    await expect(page.locator("#mb-email-0")).toHaveValue("first@example.test");
    await expect(page.locator("#mb-email-1")).toHaveValue("third@example.test");
    await expect(page.locator("#mb-save")).toBeDisabled(); // nothing changed yet
    expect(errors).toEqual([]);
  });

  test("a manager never sees or reads the members list", async ({ page }) => {
    const fixture = leagueFixture({ owner: false });
    fixture.docs["access/roster"] = { owner: "owner@example.test", members: { "first@example.test": "mw" } };
    const errors = await openApp(page, { theme: "light", hash: "setup", fixture });
    await page.waitForTimeout(1000);
    await expect(page.locator("#mb-owner")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("owner@example.test");
    expect(errors).toEqual([]);
  });
});

test.describe("who is who comes from the members list (fail closed)", () => {
  test("a listed manager is matched on first visit and the picker hides", async ({ page }) => {
    const fixture = leagueFixture({ owner: false });
    fixture.docs[whoKey("manager@example.test")] = { id: "sv" }; // only the member's own row; the full list isn't needed
    const errors = await openApp(page, { theme: "light", hash: "home", fixture });
    await expect.poll(() => page.evaluate(() => window.claude.use("db").then(db => db.doc("data/users/me/cbb").get()).then(s => (s.data() || {}).me)), { timeout: 10_000 }).toBe("sv");
    await expect(page.locator(".hdr-me")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window.__writes || []).some(w => w.path === "presence/sv")), { timeout: 10_000 }).toBe(true);
    const writes = await page.evaluate(() => window.__writes || []);
    expect(writes.some(w => /^presence\/u_/.test(w.path))).toBe(false);
    expect(writes.filter(w => PROTECTED.test(w.path))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("an id the list gave is cleared once the address leaves the list", async ({ page }) => {
    const fixture = leagueFixture({ owner: false });
    fixture.docs["data/users/test-uid/cbb"] = { me: "sv", src: "list", at: 1 };
    const errors = await openApp(page, { theme: "light", hash: "home", fixture });
    await expect.poll(() => page.evaluate(() => window.claude.use("db").then(db => db.doc("data/users/me/cbb").get()).then(s => (s.data() || {}).me)), { timeout: 10_000 }).toBe("");
    await expect(page.locator(".hdr-me")).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test("with no members list nobody is matched and the picker stays", async ({ page }) => {
    const errors = await openApp(page, { theme: "dark", hash: "home", fixture: leagueFixture({ owner: false }) });
    await expect(page.locator(".hdr-me")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1000);
    const writes = await page.evaluate(() => window.__writes || []);
    expect(writes.some(w => /^data\/users\/[^/]+\/cbb$/.test(w.path))).toBe(false);
    expect(writes.some(w => /^presence\/(mw|sv|pw)$/.test(w.path))).toBe(false);
    expect(errors).toEqual([]);
  });
});
