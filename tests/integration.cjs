const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { SMTPServer } = require("smtp-server");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const messages = [];
const smtp = new SMTPServer({
  disabledCommands: ["STARTTLS", "AUTH"],
  authOptional: true,
  onData(stream, session, callback) {
    let content = "";
    stream.on("data", (chunk) => (content += chunk));
    stream.on("end", () => {
      messages.push(content.replace(/=\r?\n/g, "").replaceAll("=7C", "|"));
      callback();
    });
  },
});
async function main() {
  const base = "http://localhost:3100";
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const secret = randomUUID();
  const env = {
    ...process.env,
    AUTH_SECRET: randomUUID(),
    NEXT_PUBLIC_APP_URL: base,
    MONGODB_URI: mongo.getUri(),
    TEST_MONGO: mongo.getUri(),
    AUTH_TRUST_HOST: "true",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "2527",
    SMTP_FROM: "test@example.com",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    CRON_SECRET: secret,
  };
  smtp.listen(2527, "127.0.0.1");
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-p",
      "3100",
      "-H",
      "127.0.0.1",
    ],
    { env, stdio: "inherit" },
  );
  try {
    for (let i = 0; i < 60; i++) {
      if (server.exitCode !== null) throw Error("Failed starting server");
      try {
        if ((await fetch(base + "/api/account")).ok) break;
      } catch {}
      await delay(250);
    }
    const account = async (action, token, password = "test-only-password") =>
      fetch(base + "/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          email: "local@example.com",
          password,
          name: "Test",
          token,
        }),
      });
    const link = () => messages.at(-1).match(/\|([a-f0-9-]{36})/)[1];
    assert.equal((await account("register")).status, 200);
    assert.equal(
      (await account("verify", link(), "wrong-password")).status,
      400,
    );
    assert.equal((await account("verify", link())).status, 200);
    assert.equal((await account("verify", link())).status, 400);
    assert.equal((await account("forgot-password")).status, 200);
    assert.equal(
      (await account("reset-password", link(), "reset-password-123")).status,
      200,
    );
    assert.equal((await fetch(base + "/api/cron")).status, 403);
    assert.equal(
      (
        await fetch(base + "/api/cron", {
          headers: { authorization: "Bearer " + secret },
        })
      ).status,
      200,
    );
    console.log(
      "Local SMTP signup, verification, single-use reset and cron authorization passed",
    );
    const tests = spawn(
      process.execPath,
      ["node_modules/@playwright/test/cli.js", "test", "--workers=2"],
      { env, stdio: "inherit" },
    );
    process.exitCode = await new Promise((resolve) =>
      tests.on("exit", (code) => resolve(code ?? 1)),
    );
  } finally {
    server.kill();
    smtp.close();
    await mongo.stop();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
