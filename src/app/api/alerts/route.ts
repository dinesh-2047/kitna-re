import { auth } from "@/auth";
import { safe, database, limit } from "@/lib/server";
import { z } from "zod";
import { ObjectId } from "mongodb";
const subscription = z.object({
  endpoint: z
    .url()
    .max(3000)
    .refine((value) => {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        !u.port &&
        !u.username &&
        !u.password &&
        [
          "fcm.googleapis.com",
          "updates.push.services.mozilla.com",
          "web.push.apple.com",
          "wns.windows.com",
        ].some((host) => u.hostname === host || u.hostname.endsWith("." + host))
      );
    }),
  keys: z.object({ p256dh: z.string().max(256), auth: z.string().max(256) }),
});
export async function GET(req: Request) {
  const id = (await auth())?.user?.id;
  if (!id) return new Response(null, { status: 401 });
  const key = { _id: new ObjectId(id) },
    users = (await database()).collection("users");
  const email = !!(process.env.SMTP_HOST && process.env.CRON_SECRET);
  const push = !!(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT &&
    process.env.CRON_SECRET
  );
  if (req.method === "POST") {
    if (!safe(req) || !(await limit("alerts" + id, 30)))
      return new Response(null, { status: 403 });
    const input = z
      .object({
        emailAlerts: z.boolean().optional(),
        subscription: subscription.nullable().optional(),
      })
      .safeParse(await req.json());
    if (!input.success) return new Response(null, { status: 400 });
    await users.updateOne(key, { $set: input.data });
  }
  const u = await users.findOne(key);
  return Response.json({
    email,
    push,
    emailOn: !!u?.emailAlerts,
    pushOn: !!u?.subscription,
  });
}
export const POST = GET;
