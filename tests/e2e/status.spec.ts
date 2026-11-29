import { expect, test } from "@playwright/test";

test("public status page shows every monitor with daily history", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "System status" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All systems operational" })).toBeVisible();
  for (const name of ["Portfolio site", "API", "Docs", "Blog"]) {
    await expect(page.getByRole("link", { name, exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("list", { name: /Daily uptime for API/ }).getByRole("listitem").filter({ visible: true })).toHaveCount(
    isMobile ? 30 : 90, // phones show the last 30 days
  );
  await expect(page.getByRole("heading", { name: "Recent incidents" })).toBeVisible();
});

test("monitor page shows stats, a response-time chart and a hover tooltip", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "API", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "API", level: 1 })).toBeVisible();
  await expect(page.getByText("Uptime, 30 days")).toBeVisible();
  const chart = page.getByRole("img", { name: /Response time for API/ });
  await expect(chart).toBeVisible();

  await page.getByRole("link", { name: "7d" }).click();
  await expect(page).toHaveURL(/range=7d/);
  await expect(page.getByText("Avg response, 7d")).toBeVisible();

  if (!isMobile) {
    const box = (await chart.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("status").filter({ hasText: /ms|No response/ })).toBeVisible();
  }
});

test("unknown monitor shows the not-found page", async ({ page }) => {
  await page.goto("/monitors/does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("admin can log in, add a website and remove it", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Admin password").fill("e2e-test-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Manage monitors" })).toBeVisible();

  const name = `E2E ${Date.now()}`;
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Address to check").fill("http://localhost:8080");
  await page.getByRole("button", { name: "Add website" }).click();
  await expect(page.getByText("Private and local network addresses can't be monitored.")).toBeVisible();

  await page.getByLabel("Address to check").fill(`https://example.com/e2e-${name.split(" ")[1]}`);
  await page.getByRole("button", { name: "Add website" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();

  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});

test.describe("API", () => {
  test("status JSON", async ({ request }) => {
    const res = await request.get("/api/status");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(["operational", "unknown"]).toContain(body.status);
    expect(body.monitors.length).toBeGreaterThanOrEqual(4); // the admin test may add one in parallel
  });

  test("cron endpoint rejects requests without the secret", async ({ request }) => {
    expect((await request.post("/api/cron/check")).status()).toBe(401);
    expect((await request.post("/api/cron/check", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);
  });

  test("uptime badge is an SVG", async ({ request }) => {
    const res = await request.get("/api/badge/00000000-0000-4000-8000-000000000001");
    expect(res.headers()["content-type"]).toContain("image/svg+xml");
    expect(await res.text()).toContain("uptime");
  });
});
