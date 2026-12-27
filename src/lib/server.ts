import { kinds } from "./finance";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
let connection: Promise<typeof mongoose> | undefined;
export async function database() {
  if (!process.env.MONGODB_URI) throw Error("Configure MongoDB first");
  connection ??= mongoose
    .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
    .then(async (m) => {
      const db = m.connection.db!;
      await Promise.all([
        ...kinds.map((k) =>
          db.collection(k).createIndex({ owner: 1, id: 1 }, { unique: true }),
        ),
        db
          .collection("transactions")
          .createIndex({ owner: 1, "data.person": 1, "data.currency": 1 }),
        db.collection("reminders").createIndex({ owner: 1, "data.date": 1 }),
        db.collection("shared").createIndex({ members: 1, date: -1 }),
        db
          .collection("sessions")
          .createIndex({ owner: 1, device: 1 }, { unique: true }),
        db.collection("limits").createIndex({ key: 1 }, { unique: true }),
        db.collection("users").createIndex({ email: 1 }, { unique: true }),
        db
          .collection("changes")
          .createIndex({ owner: 1, cursor: 1 }, { unique: true }),
        db
          .collection("changes")
          .createIndex({ owner: 1, id: 1 }, { unique: true }),
        db
          .collection("limits")
          .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      ]);
      return m;
    })
    .catch((e) => {
      connection = undefined;
      throw e;
    });
  return (await connection).connection.db!;
}
export async function limit(key: string, max = 10) {
  const db = await database();
  const v = await db
    .collection("limits")
    .findOneAndUpdate(
      { key: digest(key + Math.floor(Date.now() / 600000)) },
      {
        $inc: { n: 1 },
        $setOnInsert: { expires: new Date(Date.now() + 1200000) },
      },
      { upsert: true, returnDocument: "after" },
    );
  return v!.n <= max;
}
export const safe = (req: Request) =>
  req.headers.get("content-type") === "application/json" &&
  (!req.headers.get("origin") ||
    req.headers.get("origin") ===
      new URL(process.env.NEXT_PUBLIC_APP_URL || req.url).origin);
