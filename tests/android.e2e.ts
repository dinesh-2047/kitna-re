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
