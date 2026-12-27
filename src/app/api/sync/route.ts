import { auth } from "@/auth";
import { database, safe, limit } from "@/lib/server";
import { schema, Row } from "@/lib/finance";
import { z } from "zod";
import { ObjectId } from "mongodb";
export async function POST(req: Request) {
  if (!safe(req)) return new Response(null, { status: 403 });
  const owner = (await auth())?.user?.id;
  const input = z
    .object({
      owner: z.string(),
      cursor: z.int().nonnegative(),
      pending: z.array(z.object({ id: z.uuid(), data: schema })).max(25),
    })
    .safeParse(await req.json());
  if (!input.success) return new Response(null, { status: 400 });
  if (!owner || owner !== input.data.owner)
    return new Response(null, { status: 401 });
  if (!(await limit("sync" + owner, 600)))
    return new Response(null, { status: 429 });
  const db = await database(),
    log = db.collection("changes"),
    accepted: string[] = [];
  let conflict: Row | undefined;
  for (const { id, data } of input.data.pending) {
    const session = db.client.startSession();
    try {
      conflict = await session.withTransaction(async () => {
        const user = await db
          .collection("users")
          .findOne({ _id: new ObjectId(owner) }, { session });
        if (!user) throw Error("Account missing");
        if (await log.findOne({ owner, id }, { session })) return;
        const records = db.collection(data.kind),
          key = { owner, id: data.id },
          old = await records.findOne(key, { session });
        if (data.version !== (old?.data?.version || 0) + 1) {
          if (!old) throw Error("Invalid version");
          return old.data as Row;
        }
        const cursor = (user.cursor || 0) + 1;
        await db
          .collection("users")
          .updateOne(
            { _id: user._id },
            { $set: { cursor, lastActive: new Date() } },
            { session },
          );
        await records.replaceOne(
          key,
          { ...key, data },
          { session, upsert: true },
        );
        await log.insertOne({ owner, id, cursor, data }, { session });
      });
      if (conflict) break;
      accepted.push(id);
    } finally {
      await session.endSession();
    }
  }
  let changes = await log
    .find(
      { owner, cursor: { $gt: input.data.cursor } },
      { projection: { data: 1, id: 1, cursor: 1, _id: 0 } },
    )
    .sort({ cursor: 1 })
    .limit(25)
    .toArray();
  const more =
    changes.length === 25 ||
    (changes.length > 3 && changes.some((c) => c.data.image));
  if (more && changes.some((c) => c.data.image)) changes = changes.slice(0, 3);
  return Response.json({ changes, accepted, conflict, more });
}
