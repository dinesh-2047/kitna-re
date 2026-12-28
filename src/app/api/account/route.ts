import { database, digest, limit, safe } from "@/lib/server";
import { auth } from "@/auth";
import { kinds } from "@/lib/finance";
import { hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { mail } from "@/lib/mail";
import { compare } from "bcryptjs";
import { z } from "zod";
const reply = (message: string, status = 200) =>
  Response.json({ message }, { status });
export async function GET() {
  if (!process.env.MONGODB_URI || !process.env.AUTH_SECRET)
    return Response.json({ enabled: false });
  const owner = (await auth())?.user?.id;
  return Response.json({
    enabled: true,
    google: !!process.env.AUTH_GOOGLE_ID,
    devices: owner
      ? await (
          await database()
        )
          .collection("sessions")
          .find({ owner })
          .toArray()
      : [],
  });
}
export async function POST(req: Request) {
  if (!safe(req))
    return reply("Request couldn't be verified. Refresh and try again.", 403);
  const {
    action,
    email: raw,
    password,
    name,
    token,
    device,
    message,
  } = await req.json();
  const db = await database(),
    users = db.collection("users");
  if (["delete", "revoke", "feedback"].includes(action)) {
    const owner = (await auth())?.user?.id;
    if (!owner) return reply("Login required", 401);
    if (action === "feedback")
      await db
        .collection("feedback")
        .insertOne({
          owner,
          message: String(message).slice(0, 2000),
          date: new Date(),
        });
    if (action === "revoke")
      await db
        .collection("sessions")
        .deleteOne({ owner, device: String(device) });
    if (action === "delete") {
      await users.deleteOne({ _id: new ObjectId(owner) });
      for (const k of [
        ...kinds,
        "changes",
        "sessions",
        "feedback",
        "deliveries",
      ])
        await db.collection(k).deleteMany({ owner });
      await db.collection("shared").deleteMany({ members: owner });
    }
    return reply("Done");
  }
  const email = String(raw).toLowerCase().trim();
  if (!z.email().safeParse(email).success || !(await limit("account" + email)))
    return reply("Invalid address or too many attempts", 400);
  if (action === "register" || action === "reset-password") {
    if (
      typeof password !== "string" ||
      password.length < 6 ||
      Buffer.byteLength(password) > 72
    )
      return reply("Use at least 6 characters and at most 72 bytes", 400);
  }
  if (action === "verify" || action === "reset-password") {
    if (action === "verify") {
      const account = await users.findOne({
        email,
        token: digest(String(token)),
        purpose: action,
        expires: { $gt: new Date() },
      });
      if (!account || !(await compare(String(password), account.passwordHash)))
        return reply("Check your password and verification link", 400);
    }
    const u = await users.findOneAndUpdate(
      {
        email,
        token: digest(String(token)),
        purpose: action,
        expires: { $gt: new Date() },
      },
      {
        $set:
          action === "verify"
            ? { verified: true }
            : { passwordHash: await hash(password, 12), verified: true },
        $unset: { token: 1 },
      },
      { returnDocument: "after" },
    );
    if (!u) return reply("Invalid or expired link", 400);
    await db.collection("sessions").deleteMany({ owner: String(u._id) });
    return reply("You can now log in");
  }
  if (!process.env.SMTP_HOST)
    return reply("Email service unavailable.", 503);
  const code = crypto.randomUUID(),
    purpose = action === "register" ? "verify" : "reset-password";
  const fields = {
    token: digest(code),
    purpose,
    expires: new Date(Date.now() + 3600000),
  };
  const existing = await users.findOne({ email });
  let send = false;
  if (action === "register" && !existing) {
    await users.insertOne({
      email,
      name: String(name).slice(0, 80),
      passwordHash: await hash(password, 12),
      createdAt: new Date(),
      verified: false,
      ...fields,
    });
    send = true;
  }
  if (
    existing &&
    ((action === "forgot-password" && existing.verified) ||
      (action === "register" && !existing.verified))
  ) {
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          ...fields,
          ...(action === "register"
            ? { passwordHash: await hash(password, 12) }
            : {}),
        },
      },
    );
    send = true;
  }
  if (send)
    await mail(
      email,
      "kitna-re • " + purpose,
      "Open this link within one hour to continue: " +
        process.env.NEXT_PUBLIC_APP_URL +
        "/" +
        purpose +
        "#" +
        encodeURIComponent(email) +
        "|" +
        code,
    );
  return reply("Check your email for a link if eligible.");
}
