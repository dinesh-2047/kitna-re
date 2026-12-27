import { database, digest } from "@/lib/server";
import { delta, sum, Row } from "@/lib/finance";
import { ObjectId } from "mongodb";
import { mail } from "@/lib/mail";
import * as webpush from "web-push";
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 403 });
  const db = await database();
  let delivered = 0,
    failed = 0;
  const text =
    "You have a payment reminder. Open kitna-re to review your ledger.";
  for await (const user of db
    .collection("users")
    .find({
      verified: true,
      suspended: { $ne: true },
      $or: [{ emailAlerts: true }, { subscription: { $type: "object" } }],
    })) {
    const owner = String(user._id);
    for await (const item of db
      .collection("reminders")
      .find({
        owner,
        "data.deleted": { $ne: true },
        "data.date": { $lte: new Date().toISOString() },
      })) {
      const r: Row = item.data;
      const records = await db
        .collection("transactions")
        .find(
          {
            owner,
            "data.person": r.person,
            "data.currency": r.currency,
            "data.deleted": { $ne: true },
          },
          { projection: { "data.amount": 1, "data.type": 1 } },
        )
        .toArray();
      if (!sum(records.map((x) => delta(x.data)))) continue;
      for (const channel of ["email", "push"]) {
        if (channel === "email" ? !user.emailAlerts : !user.subscription)
          continue;
        const key = {
          _id: new ObjectId(
            digest([owner, r.id, r.date, channel].join("/")).slice(0, 24),
          ),
        };
        const log = db.collection("deliveries");
        const claim = await log.updateOne(
          key,
          { $setOnInsert: { owner, date: new Date(), channel } },
          { upsert: true },
        );
        if (!claim.upsertedCount) continue;
        try {
          if (channel === "email")
            await mail(user.email, "kitna-re reminder", text);
          else
            await webpush.sendNotification(user.subscription, text, {
              timeout: 10000,
              vapidDetails: {
                subject: process.env.VAPID_SUBJECT!,
                privateKey: process.env.VAPID_PRIVATE_KEY!,
                publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
              },
            });
          delivered++;
        } catch {
          failed++;
          await log.updateOne(key, { $set: { failed: true } });
        }
      }
    }
  }
  return Response.json({ delivered, failed });
}
