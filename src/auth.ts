import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { database, limit } from "@/lib/server";
import { ObjectId } from "mongodb";
export const { handlers, auth } = NextAuth({
  providers: [
    ...(process.env.AUTH_GOOGLE_ID ? [Google] : []),
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(c) {
        const email = String(c.email).trim().toLowerCase();
        if (!(await limit(email))) return null;
        const u = await (
          await database()
        )
          .collection("users")
          .findOne({ email });
        if (
          !u?.passwordHash ||
          !u.verified ||
          u.suspended ||
          !(await compare(String(c.password), u.passwordHash))
        )
          return null;
        return { id: String(u._id), name: u.name, email };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      if (!profile?.email_verified || !profile.email) return false;
      const email = profile.email.toLowerCase();
      const u = await (
        await database()
      )
        .collection("users")
        .findOneAndUpdate(
          { email },
          {
            $setOnInsert: {
              name: profile.name,
              createdAt: new Date(),
              verified: true,
            },
          },
          { upsert: true, returnDocument: "after" },
        );
      return !u?.suspended && !!u?.verified;
    },
    async jwt({ token, user }) {
      const db = await database();
      if (user) {
        const u = await db
          .collection("users")
          .findOne({ email: user.email!.toLowerCase() });
        if (!u || u.suspended) return null;
        token.sub = String(u._id);
        token.device = crypto.randomUUID();
        await db
          .collection("sessions")
          .insertOne({
            owner: token.sub,
            device: token.device,
            date: new Date(),
          });
      }
      if (
        !(await db
          .collection("sessions")
          .findOne({ owner: token.sub, device: token.device })) ||
        !(await db
          .collection("users")
          .findOne({ _id: new ObjectId(token.sub), suspended: { $ne: true } }))
      )
        return null;
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token)
        await (
          await database()
        )
          .collection("sessions")
          .deleteOne({ device: message.token.device });
    },
  },
});
