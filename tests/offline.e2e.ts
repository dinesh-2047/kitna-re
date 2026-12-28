import { expect, test } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash } from "bcryptjs";

test.skip(!process.env.TEST_MONGO, "Only run against disposable replica set");

test.beforeEach(async ({ page }) => {
  const db = new MongoClient(process.env.TEST_MONGO!);
  const email = crypto.randomUUID() + "@example.com";
  const password = crypto.randomUUID();
  try {
    await db
      .db()
      .collection("users")
      .insertOne({
        email,
        verified: true,
        passwordHash: await hash(password, 10),
        createdAt: new Date(),
      });
  } finally {
    await db.close();
  }
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator(".balance h2")).toHaveText("₹0");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
});
test("50 offline saves survive closing, editing, settling and restoring", async ({
  page,
  context,
}) => {
  page.on("pageerror", (e) => console.log(e.message));
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Add person" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Isha");
  await page.getByText("Save person").click();
  await expect(page.getByText("Isha", { exact: false }).first()).toBeVisible();
  for (let i = 1; i <= 50; i++) {
    await page.getByRole("button", { name: "Give money" }).click();
    await page
      .getByRole("dialog")
      .locator("select")
      .first()
      .selectOption({ index: 1 });
    await page.getByPlaceholder("0.00").fill(String(i));
    await page.getByText("Save transaction").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.close();
  const p = await context.newPage();
  await p.goto("/dashboard");
  await expect(p.locator(".balance h2")).toHaveText("+₹1,275");
  await p.locator(".entry").filter({ hasText: "Isha" }).first().click();
  await p.locator(".entry").first().click();
  await p.getByPlaceholder("0.00").fill("50.50");
  await p.getByText("Save transaction").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.reload();
  await expect(p.locator("h2 .positive")).toHaveText("+₹1,275.50");
  await p.getByText("Settle balance").click();
  await p.getByText("Save transaction").click();
  await expect(p.getByText("Settled", { exact: true })).toBeVisible();
  p.on("dialog", (d) => d.accept());
  await p.locator(".entry").filter({ hasText: "Settlement" }).first().click();
  await p.getByText("Delete transaction").click();
  await expect(p.locator("h2 .positive")).toHaveText("+₹1,275.50");
  await p.goto("/settings");
  await p.getByText(/Restore Settlement/).click();
  await expect(p.getByText(/Restore Settlement/)).toHaveCount(0);
  await p.goto("/dashboard");
  await expect(p.locator(".balance h2")).toHaveText("₹0");
  await p.goto("/backup");
  const event = p.waitForEvent("download");
  await p.getByRole("button", { name: "PDF", exact: true }).click();
  expect((await event).suggestedFilename()).toMatch(/pdf$/);
  const workbook = p.waitForEvent("download");
  await p.getByRole("button", { name: "Excel", exact: true }).click();
  expect((await workbook).suggestedFilename()).toMatch(/xlsx$/);
});
test("responsive Trips, dark mode and offline reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/trips");
  await page.getByRole("button", { name: "New trip" }).click();
  await page.getByLabel("Trip name").fill("Goa");
  await page.getByRole("button", { name: "Create trip", exact: true }).click();
  await expect(page.getByText(/Goa ·/)).toBeVisible();
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByText(/Goa ·/)).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.goto("/dashboard");
  await expect(page.locator(".balance h2")).toHaveText("₹0");
});
test("PIN, encrypted backup and duplicate restore", async ({ page }) => {
  await page.getByRole("button", { name: "Add person" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Isha");
  await page.getByText("Save person").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings" }).first().click();
  await page.getByLabel("New PIN").fill("123456");
  await page.getByLabel("Repeat PIN").fill("123456");
  await page.getByText("Enable PIN").click();
  await page.getByText("Lock now").click();
  await page.getByLabel("Enter PIN").fill("123456");
  await page.getByText("Unlock", { exact: true }).click();
  await page.getByRole("button", { name: "Backup" }).first().click();
  await page.getByLabel("Optional encryption password").fill("test password");
  const event = page.waitForEvent("download");
  await page.getByText("Download encrypted backup").click();
  const file = await event;
  page.on("dialog", (dialog) => {
    expect(dialog.message()).toContain("0 new records");
    dialog.accept();
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "backup.enc",
    mimeType: "application/octet-stream",
    buffer: await (
      await import("node:fs/promises")
    ).readFile(await file.path()),
  });
  await expect(page.getByText("Import complete")).toBeVisible();
});
test("dashboard renders 10,000 persisted records", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.locator(".balance h2")).toHaveText("₹0");
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("kitna-re-" + localStorage.owner);
      req.onsuccess = () => {
        const db = req.result,
          tx = db.transaction(["people", "transactions"], "readwrite");
        const person = crypto.randomUUID();
        const base = {
          currency: "INR",
          date: new Date().toISOString(),
          version: 1,
        };
        tx.objectStore("people").put({
          ...base,
          id: person,
          name: "Scale test",
          kind: "people",
        });
        for (let i = 0; i < 10000; i++)
          tx.objectStore("transactions").put({
            ...base,
            id: crypto.randomUUID(),
            kind: "transactions",
            person,
            amount: 100,
            type: "Money lent",
            name: "Loan " + i,
          });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => reject(tx.error);
      };
    });
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  const start = Date.now();
  await page.reload();
  await expect(page.locator(".balance h2")).toHaveText("+₹10,000");
  console.log(
    "Offline navigation to 10k balance visible, ms",
    Date.now() - start,
  );
});
test("storage failures abort local save", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Add person" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Quota test");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "people")
        throw new DOMException("Quota reached", "QuotaExceededError");
      return put.call(this, value, key);
    };
  });
  await page.getByText("Save person").click();
  await expect(page.getByText(/Quota reached/)).toBeVisible();
  await page.reload();
  await expect(page.locator(".balance h2")).toHaveText("₹0");
  await expect(page.getByText("Quota test")).toHaveCount(0);
});

test("app resumes the authenticated and offline ledger, then logs out to login", async ({
  page,
  context,
}) => {
  await page.goto("/login?app=android");
  await expect(page.locator(".balance h2")).toHaveText("₹0");
  await expect(page.locator("aside .brand")).toHaveAttribute(
    "href",
    "/dashboard",
  );
  await context.setOffline(true);
  await page.goto("/login?app=android");
  await expect(page.locator(".balance h2")).toHaveText("₹0");
  await context.setOffline(false);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await expect(page.locator(".brand")).toHaveAttribute("href", "/login");
});

test("an expired session on app launch stays on sign-in", async ({
  page,
  context,
}) => {
  await context.clearCookies();
  await page.goto("/login?app=android");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("owner"))).toBeNull();
});
