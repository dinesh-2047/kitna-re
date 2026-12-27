import { auth } from "@/auth";
import { database, safe, limit } from "@/lib/server";
import { currencies } from "@/lib/finance";
import { ObjectId } from "mongodb";
import { z } from "zod";
export async function GET(req: Request) {
  const u = (await auth())?.user;
  if (!u?.id) return new Response(null, { status: 401 });
  const db = await database(),
    shared = db.collection("shared");
  if (req.method === "POST") {
    if (!safe(req) || !(await limit("shared" + u.id, 60)))
      return new Response(null, { status: 403 });
    const data = await req.json();
    if (data.id) {
      const result = await shared.updateOne(
        {
          _id: new ObjectId(String(data.id)),
          recipient: u.id,
          status: "Pending",
        },
        {
          $set: {
            status: z
              .enum(["Accepted", "Rejected", "Disputed"])
              .parse(data.status),
          },
        },
      );
      if (!result.modifiedCount) return new Response(null, { status: 409 });
    } else {
      const { name, email, amount, currency, direction } = z
        .object({
          name: z.string().max(200),
          email: z.email(),
          amount: z.int().positive().max(999999999999),
          currency: z.enum(currencies),
          direction: z.enum(["Lent", "Borrowed"]),
        })
        .parse(data);
      const target = await db
        .collection("users")
        .findOne({ email: email.toLowerCase(), verified: true });
      if (!target || String(target._id) === u.id)
        return Response.json(
          { message: "Select another registered account" },
          { status: 400 },
        );
      await shared.insertOne({
        name,
        amount,
        currency,
        members: [u.id, String(target._id)],
        recipient: String(target._id),
        sender: u.email,
        email: target.email,
        sign: direction === "Lent" ? 1 : -1,
        status: "Pending",
        date: new Date(),
      });
    }
  }
  return Response.json(
    (await shared.find({ members: u.id }).sort({ date: -1 }).toArray()).map(
      (x) =>
        x.recipient === u.id
          ? {
              ...x,
              email: x.sender,
              status: x.status === "Pending" ? "Incoming" : x.status,
              sign: -x.sign,
            }
          : x,
    ),
  );
}
export const POST = GET;
