import { expect, test } from "@playwright/test";

// Expected values come from server/test/fixtures/real-sample.xml.

const cards = (page) => page.locator(".airport");
const card = (page, code) => cards(page).filter({ has: page.getByRole("heading", { name: code, exact: true }) });
const markers = (page) => page.locator("path.leaflet-interactive");
const typeFilter = (page) => page.getByLabel("Type");
const severityFilter = (page) => page.getByLabel("Minimum severity");

test.beforeEach(async ({ page }) => {
  // Don't depend on (or load) OpenStreetMap's servers.
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
});

test.describe("viewing delays", () => {
  test.beforeEach(({ page }) => page.goto("/"));

  test("shows the summary and one card per airport, worst first", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1, name: "FAA Airport Delays" })).toBeVisible();
    await expect(page.getByText("18 active · FAA update: Fri Oct 16 21:09:55 2026 GMT")).toBeVisible();
    await expect(cards(page)).toHaveCount(13);
    await expect(cards(page).getByRole("heading").first()).toHaveText("PHL");
    await expect(cards(page).getByRole("heading").nth(1)).toHaveText("TEB");
  });

  test("groups all of an airport's events on its card", async ({ page }) => {
    const phl = card(page, "PHL");
    await expect(phl).toContainText("Philadelphia International Airport");
    const events = phl.getByRole("listitem");
    await expect(events).toHaveCount(2);
    await expect(events.nth(0)).toContainText(/Ground stop.*severe.*until 6:00 pm EDT/);
    await expect(events.nth(1)).toContainText(/Ground delay.*moderate.*avg 57 min, max 245 min/);
  });

  test("shows restricted closures as minor and partial", async ({ page }) => {
    await expect(card(page, "LAX").getByRole("listitem")).toContainText(/Closure.*minor.*partial closure/);
  });
});

test.describe("filtering", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("18 active")).toBeVisible();
  });

  for (const [label, count] of [["Ground stop", 2], ["Ground delay", 10], ["Arrival/departure delay", 3], ["Closure", 3]]) {
    test(`by type: ${label}`, async ({ page }) => {
      await typeFilter(page).selectOption({ label });
      await expect(page.getByText(`${count} active`)).toBeVisible();
      await expect(cards(page)).toHaveCount(count);
    });
  }

  for (const [label, count] of [["Moderate", 15], ["Major", 9], ["Severe", 2]]) {
    test(`by minimum severity: ${label}`, async ({ page }) => {
      await severityFilter(page).selectOption({ label });
      await expect(page.getByText(`${count} active`)).toBeVisible();
    });
  }

  test("combines filters, shows an empty state, and can be reset", async ({ page }) => {
    await typeFilter(page).selectOption({ label: "Closure" });
    await severityFilter(page).selectOption({ label: "Severe" });
    await expect(page.getByText("No delays match these filters.")).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await expect(markers(page)).toHaveCount(0);

    await typeFilter(page).selectOption({ label: "All" });
    await severityFilter(page).selectOption({ label: "Any" });
    await expect(page.getByText("18 active")).toBeVisible();
    await expect(cards(page)).toHaveCount(13);
  });
});

test.describe("map", () => {
  test("shows a marker per airport and follows the filters", async ({ page }) => {
    await page.goto("/");
    await expect(markers(page)).toHaveCount(13);
    await typeFilter(page).selectOption({ label: "Ground stop" });
    await expect(markers(page)).toHaveCount(2);
  });

  test("opens a popup with airport details", async ({ page }) => {
    await page.goto("/");
    await typeFilter(page).selectOption({ label: "Ground stop" });
    await expect(markers(page)).toHaveCount(2);
    await markers(page).first().click();
    const popup = page.locator(".leaflet-popup-content");
    await expect(popup).toContainText("PHL · Philadelphia International Airport");
    await expect(popup).toContainText("1 active event (severe)");
  });

  test("lists airports with no known location", async ({ page }) => {
    const event = { airportCode: "ZZZ", type: "ground_stop", severity: "severe", reason: "fog", endTime: null, airport: null };
    await page.route("**/api/delays?*", (route) => route.fulfill({ json: { updatedAt: null, count: 1, events: [event] } }));
    await page.goto("/");
    await expect(page.getByText("Not shown on map (location unknown): ZZZ")).toBeVisible();
    await expect(page.getByText("FAA update: unknown")).toBeVisible();
    await expect(card(page, "ZZZ")).toBeVisible();
    await expect(markers(page)).toHaveCount(0);
  });
});

test.describe("loading and errors", () => {
  test("shows a loading message until data arrives", async ({ page }) => {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route("**/api/delays?*", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/");
    await expect(page.getByText("Loading…")).toBeVisible();
    release();
    await expect(page.getByText("18 active")).toBeVisible();
    await expect(page.getByText("Loading…")).toBeHidden();
  });

  test("shows an error, then recovers on the next poll", async ({ page }) => {
    await page.clock.install();
    let failing = true;
    await page.route("**/api/delays?*", (route) => (failing ? route.fulfill({ status: 500, json: {} }) : route.continue()));
    await page.goto("/");
    await expect(page.getByRole("alert")).toHaveText("Could not load delays: Request failed (500)");

    failing = false;
    await page.clock.runFor(60_000);
    await expect(page.getByText("18 active")).toBeVisible();
    await expect(page.getByRole("alert")).toBeHidden();
  });

  test("keeps showing the last data when a later poll fails", async ({ page }) => {
    await page.clock.install();
    let failing = false;
    await page.route("**/api/delays?*", (route) => (failing ? route.fulfill({ status: 500, json: {} }) : route.continue()));
    await page.goto("/");
    await expect(cards(page)).toHaveCount(13);

    failing = true;
    await page.clock.runFor(60_000);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(cards(page)).toHaveCount(13);
  });
});
