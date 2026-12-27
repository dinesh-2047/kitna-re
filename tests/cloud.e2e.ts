import { test, expect, APIRequestContext } from "@playwright/test";
import { MongoClient } from "mongodb";
import { hash } from "bcryptjs";
import { row, types } from "../src/lib/finance";
test.skip(!process.env.TEST_MONGO, "Only run against disposable replica set");
test("sessions, ownership, replay, conflicting edits, canonical proposals", async ({
  request,
  playwright,
}) => {
  const db = new MongoClient(process.env.TEST_MONGO!);
  const second = await playwright.request.newContext({
    baseURL: "http://localhost:3100",
  });
  async function login(c: APIRequestContext) {
    const email = crypto.randomUUID() + "@example.com",
      password = crypto.randomUUID();
    const { insertedId } = await db
      .db()
      .collection("users")
      .insertOne({
        email,
        verified: true,
        passwordHash: await hash(password, 10),
        createdAt: new Date(),
      });
    const { csrfToken } = await (await c.get("/api/auth/csrf")).json();
    await c.post("/api/auth/callback/credentials", {
      form: { email, password, csrfToken },
    });
    const session = await (await c.get("/api/auth/session")).json();
    expect(session.user.id).toBe(String(insertedId));
    return { email, owner: String(insertedId) };
  }
  try {
    const pending = [
      {
        id: crypto.randomUUID(),
        data: { ...row("people", "INR", "Alex"), version: 1 },
      },
    ];
    const sync = (
      context: APIRequestContext,
      owner: string,
      items: unknown[] = pending,
    ) =>
      context.post("/api/sync", { data: { owner, cursor: 0, pending: items } });
    expect((await sync(request, "bad")).status()).toBe(401);
    const a = await login(request),
      b = await login(second);
    expect((await sync(second, a.owner)).status()).toBe(401);
    expect((await request.get("/api/admin")).status()).toBe(403);
    const changes = Array.from({ length: 50 }, () => ({
      id: crypto.randomUUID(),
      data: {
        ...row("transactions"),
        type: types[0],
        person: pending[0].data.id,
        amount: 100,
        version: 1,
      },
    }));
    await sync(request, a.owner);
    for (const batch of [changes.slice(0, 25), changes.slice(25)])
      for (let k = 0; k < 2; k++)
        expect(
          (await (await sync(request, a.owner, batch)).json()).accepted,
        ).toHaveLength(25);
    expect(
      await db
        .db()
        .collection("transactions")
        .countDocuments({ owner: a.owner }),
    ).toBe(50);
    expect(
      (await (await sync(second, b.owner, [])).json()).changes,
    ).toHaveLength(0);
    expect(
      (
        await (
          await sync(request, a.owner, [
            { ...changes[0], id: crypto.randomUUID() },
          ])
        ).json()
      ).conflict.amount,
    ).toBe(100);
    expect(
      (
        await sync(request, a.owner, [
          { id: crypto.randomUUID(), data: { ...changes[0].data, amount: -1 } },
        ])
      ).status(),
    ).toBe(400);
    const proposal = await (
      await request.post("/api/shared", {
        data: {
          name: "Meal",
          amount: 1200,
          currency: "INR",
          direction: "Lent",
          email: b.email,
        },
      })
    ).json();
    expect(
      (
        await request.post("/api/shared", {
          data: { id: proposal[0]._id, status: "Accepted" },
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await (
          await second.post("/api/shared", {
            data: { id: proposal[0]._id, status: "Accepted" },
          })
        ).json()
      )[0].sign,
    ).toBe(-1);
    expect((await (await request.get("/api/shared")).json())[0].status).toBe(
      "Accepted",
    );
    await db.db().collection("sessions").deleteMany({ owner: a.owner });
    expect((await sync(request, a.owner)).status()).toBe(401);
  } finally {
    await db.close();
    await second.dispose();
  }
});
test("sign in, queue offline changes, reconnect and load on another device", async ({
  browser,
}) => {
  const db = new MongoClient(process.env.TEST_MONGO!);
  const email = crypto.randomUUID() + "@example.com",
    password = crypto.randomUUID();
  const { insertedId } = await db
    .db()
    .collection("users")
    .insertOne({
      email,
      verified: true,
      passwordHash: await hash(password, 10),
      createdAt: new Date(),
    });
  async function device() {
    const ctx = await browser.newContext({ baseURL: "http://localhost:3100" });
    const p = await ctx.newPage();
    await p.goto("/login");
    await p.getByLabel("Email").fill(email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    await p.getByRole("button", { name: "Log in" }).click();
    await expect(p.locator(".balance")).toBeVisible();
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    return p;
  }
  try {
    const p = await device();
    await p.context().setOffline(true);
    await p.getByRole("button", { name: "Add person" }).first().click();
    await p.getByLabel("Name", { exact: true }).fill("Rahul");
    await p.getByText("Save person").click();
    await p.getByRole("button", { name: "More", exact: true }).click();
    await p.getByText("Bulk entry", { exact: true }).click();
    await p
      .locator("textarea")
      .fill(
        Array.from({ length: 50 }, (_, i) => "Rahul,lent,10,Meal " + i).join(
          "\n",
        ),
      );
    await p.getByText("Preview", { exact: true }).click();
    await p.getByText("Confirm all").click();
    await expect(p.locator(".balance h2")).toHaveText("+₹500");
    await p.close();
    const p2 = await p.context().newPage();
    await p2.goto("/dashboard");
    await expect(p2.locator(".balance h2")).toHaveText("+₹500");
    await p2.context().setOffline(false);
    await expect
      .poll(
        () =>
          db
            .db()
            .collection("transactions")
            .countDocuments({ owner: String(insertedId) }),
        { timeout: 20000 },
      )
      .toBe(50);
    const second = await device();
    await expect(second.locator(".balance h2")).toHaveText("+₹500");
    await second.context().close();
    await p2.context().close();
  } finally {
    await db.close();
  }
});
