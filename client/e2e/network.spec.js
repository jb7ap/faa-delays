import { expect, test } from "@playwright/test";

// Delays come from server/test/fixtures/real-sample.xml: 13 airports, 11 at moderate or worse, 9 major, 2 severe.

const graph = (page) => page.getByRole("group", { name: "Airport route network" });
const airports = (page) => graph(page).getByRole("button", { name: /active/ });
const node = (page, code) => graph(page).getByRole("button", { name: new RegExp(`^${code}\\b.*active`) });
const details = (page) => page.getByRole("region", { name: "Selected airport" });
const severityFilter = (page) => page.getByLabel("Minimum severity");
const layoutPicker = (page) => page.getByLabel("Layout");

test.beforeEach(async ({ page }) => {
  // Don't depend on (or load) OpenStreetMap's servers.
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto("/#/network");
  await expect(node(page, "PHL")).toBeVisible();
});

test("is reachable from the navigation, and back", async ({ page }) => {
  await page.getByRole("link", { name: "Delays" }).click();
  await expect(page.getByText("18 active")).toBeVisible();
  await page.getByRole("link", { name: "Route network" }).click();
  await expect(graph(page)).toBeVisible();
});

test("always includes IAD, with all of its routes", async ({ page }) => {
  await node(page, "IAD").focus();
  await page.keyboard.press("Enter");
  await expect(details(page)).toContainText("Washington Dulles International Airport");
  // Including routes flown by a single airline.
  await expect.poll(() => graph(page).locator(".leaflet-overlay-pane path:not(.plane)").count()).toBeGreaterThanOrEqual(48);
});

for (const layout of ["Map", "Force-directed"]) {
  test.describe(`${layout} layout`, () => {
    test.beforeEach(({ page }) => layoutPicker(page).selectOption({ label: layout }));

    test("clicking an airport shows its delays", async ({ page }) => {
      await expect(details(page)).toContainText("Select an airport to see its delays");
      await node(page, "PHL").click();
      await expect(node(page, "PHL")).toHaveAttribute("aria-pressed", "true");
      await expect(details(page).getByRole("heading")).toHaveText("PHL");
      await expect(details(page)).toContainText("Ground stop");
      await expect(details(page)).toContainText("avg 57 min, max 245 min");
    });

    test("an airport without delays says so, using the keyboard", async ({ page }) => {
      await node(page, "ATL").focus();
      await page.keyboard.press("Enter");
      await expect(details(page).getByRole("heading")).toHaveText("ATL");
      await expect(details(page)).toContainText("No active delays.");
    });

    test("the selection can be cleared, by clicking again or with the button", async ({ page }) => {
      for (const clear of [() => node(page, "BOS").click(), () => page.getByRole("button", { name: "Clear selection" }).click()]) {
        await node(page, "BOS").click();
        await expect(details(page).getByRole("heading")).toHaveText("BOS");
        await clear();
        await expect(node(page, "BOS")).toHaveAttribute("aria-pressed", "false");
        await expect(details(page)).toContainText("Select an airport to see its delays");
      }
    });

    test("filters by severity", async ({ page }) => {
      for (const [value, count] of [["minor", 13], ["moderate", 11], ["major", 9], ["severe", 2]]) {
        await severityFilter(page).selectOption(value);
        await expect(page.getByText(`${count} airports shown`)).toBeVisible();
        await expect(airports(page)).toHaveCount(count);
      }
    });

    test("filtering out the selected airport clears the details", async ({ page }) => {
      await node(page, "BOS").click();
      await expect(details(page).getByRole("heading")).toHaveText("BOS");
      await severityFilter(page).selectOption("severe");
      await expect(details(page)).toContainText("Select an airport to see its delays");
    });
  });
}

test("the map draws routes, and fewer when filtered", async ({ page }) => {
  const routes = graph(page).locator(".leaflet-overlay-pane path:not(.plane)");
  await expect(routes.first()).toBeAttached();
  await expect(graph(page).locator(".plane").first()).toBeAttached();
  const all = await routes.count();
  await severityFilter(page).selectOption("severe");
  await expect.poll(() => routes.count()).toBeLessThan(all);
  expect(await routes.count()).toBeGreaterThan(0);
});

test("routes are colored by the delays in their direction", async ({ page }) => {
  await layoutPicker(page).selectOption({ label: "Force-directed" });
  const route = (id) => graph(page).locator(`path[data-route="${id}"]`);
  // LGA has a moderate departure delay and a moderate ground delay.
  await expect(route("LGA-ATL")).toHaveAttribute("data-severity", "moderate");
  // PHL has a ground stop, which holds arrivals only; ATL has no delays.
  await expect(route("ATL-PHL")).toHaveAttribute("data-severity", "severe");
  await expect(route("ATL-LAX")).toHaveCount(0); // LAX only has a partial closure
  await expect(route("PHL-ATL")).toHaveCount(0); // hidden until an airport is selected

  await node(page, "PHL").click();
  await expect(route("PHL-ATL")).toHaveAttribute("data-severity", "none");
  await expect(route("LGA-ATL")).toHaveCount(0);
});

test("dragging in the force-directed graph moves an airport without selecting it", async ({ page }) => {
  await layoutPicker(page).selectOption({ label: "Force-directed" });
  const dot = node(page, "PHL").locator(".node-dot");
  const before = await dot.boundingBox();
  const [x, y] = [before.x + before.width / 2, before.y + before.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + 60, { steps: 5 });
  await expect.poll(async () => (await dot.boundingBox()).x - before.x).toBeGreaterThan(80);
  await page.mouse.up();
  await expect(details(page)).toContainText("Select an airport to see its delays");
});
