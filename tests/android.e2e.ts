import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("homepage delivers the signed APK even under service worker control", async ({
  page,
  request,
}) => {
  const path = "/downloads/kitna-re.apk";
  const expected = await readFile("public" + path);
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain(
    "application/vnd.android.package-archive",
  );
  expect(response.headers()["content-disposition"]).toContain(
    'attachment; filename="kitna-re.apk"',
  );
  expect((await response.body()).equals(expected)).toBe(true);

  const links = await request.get("/.well-known/assetlinks.json");
  expect(links.headers()["content-type"]).toContain("application/json");
  expect(await links.json()).toEqual(
    JSON.parse(await readFile("public/.well-known/assetlinks.json", "utf8")),
  );

  await page.goto("/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (const width of [320, 375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    const link = page
      .locator(".hero")
      .getByRole("link", { name: "Download APK" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", path);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const target of [".hero", "#offline"]) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(target).getByRole("link", { name: "Download APK" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("kitna-re.apk");
    expect((await readFile(await download.path())).equals(expected)).toBe(true);
  }
});

test("Android cold launch, brand links and cached startup never render the marketing page", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (
            node instanceof Element &&
            (node.matches(".site") || node.querySelector(".site"))
          )
            sessionStorage.setItem("sawLanding", "yes");
        }
    }).observe(document, { subtree: true, childList: true });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login?app=android");
  const login = page.getByRole("heading", { name: "Welcome back" });
  await expect(login).toBeVisible();
  await expect(page.locator(".brand")).toHaveAttribute("href", "/login");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.getByText("Create an account →").click();
  await page.locator(".brand").click();
  await expect(login).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(login).toBeVisible();
  await page.reload();
  await expect(login).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("sawLanding")),
  ).toBeNull();
  const tab = await context.newPage();
  await tab.goto("/");
  await expect(tab.locator(".site .hero")).toBeVisible();
});

test("standalone app root opens sign-in", async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      original(query === "(display-mode: standalone)" ? "all" : query);
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});
