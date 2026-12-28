import NextAuth, { CredentialsSignin } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { database, limit } from "@/lib/server";
import { ObjectId } from "mongodb";
class GoogleAccountError extends CredentialsSignin {
  code = "google_account";
}
class UnverifiedAccountError extends CredentialsSignin {
  code = "unverified_account";
}
export const { handlers, auth } = NextAuth({
  pages: { signIn: "/login", error: "/login" },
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
        if (!u || u.suspended) return null;
        if (!u.passwordHash) {
          if (u.verified) throw new GoogleAccountError();
          return null;
        }
        if (!(await compare(String(c.password), u.passwordHash))) return null;
        if (!u.verified) throw new UnverifiedAccountError();
        return { id: String(u._id), name: u.name, email };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      if (!profile?.email_verified || !profile.email)
        return "/login?error=unverified_google";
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
      if (u?.suspended) return "/login?error=suspended";
      if (!u?.verified) return "/login?error=unverified_account";
      return true;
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
