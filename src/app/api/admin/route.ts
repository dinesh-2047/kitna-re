import { auth } from "@/auth";
import { database, safe } from "@/lib/server";
import { ObjectId } from "mongodb";
export async function GET(req: Request) {
  const user = (await auth())?.user;
  if (!user?.email || user.email !== process.env.ADMIN_EMAIL)
    return new Response(null, { status: 403 });
  const db = await database(),
    users = db.collection("users");
  if (req.method === "POST") {
    if (!safe(req)) return new Response(null, { status: 403 });
    const { id, suspended } = await req.json();
    if (id !== user.id && typeof suspended === "boolean") {
      await users.updateOne({ _id: new ObjectId(id) }, { $set: { suspended } });
      await db.collection("sessions").deleteMany({ owner: String(id) });
      await db
        .collection("adminLogs")
        .insertOne({ by: user.id, id, suspended, date: new Date() });
    }
  }
  return Response.json({
    users: await users
      .find(
        {},
        { projection: { email: 1, suspended: 1, createdAt: 1, lastActive: 1 } },
      )
      .toArray(),
    transactions: await db.collection("transactions").countDocuments(),
    feedback: await db.collection("feedback").find().limit(100).toArray(),
    storage: (await db.stats()).dataSize,
  });
}
export const POST = GET;
