import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import prisma from "@/lib/prisma";
import { mergeGuestCartIntoUserCart } from "@/modules/cart/cart.service";
import { hashPassword, verifyPassword } from "@/lib/password";
import { isValidGuestSessionId } from "@/lib/cartSession";
import { getClientIp, rateLimitAll } from "@/lib/rateLimit";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// How often a session's role/version is re-read from the database. Demoting,
// deleting, or changing the password of a user takes effect within this window.
const SESSION_RECHECK_MS = 5 * 60 * 1000;

// Compared against when the email is unknown, so a missing account costs the
// same scrypt work as a wrong password and response timing doesn't reveal it.
const DUMMY_PASSWORD_HASH = hashPassword("dummy-password-for-timing-only");

async function loadSessionUser(userId) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, email: true, name: true, avatarUrl: true, image: true, sessionVersion: true }
  });
}

export const authOptions = {
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        guestSessionId: { label: "Guest Session", type: "text" }
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password are required.");
        }

        const email = credentials.email.trim().toLowerCase();

        // Per-account limit stops password guessing even from rotating IPs.
        const allowed = await rateLimitAll([
          { key: `login:ip:${req ? getClientIp(req) : "unknown"}`, limit: 20, windowMs: 15 * 60_000 },
          { key: `login:email:${email}`, limit: 10, windowMs: 15 * 60_000 }
        ]);

        if (!allowed) {
          throw new Error("Too many sign-in attempts. Please try again later.");
        }

        const user = await prisma.user.findUnique({
          where: { email }
        });

        const isValid = verifyPassword(credentials.password, user?.password || DUMMY_PASSWORD_HASH);

        if (!user || !user.password || !isValid) {
          throw new Error("Invalid email or password.");
        }

        if (!user.emailVerified) {
          throw new Error("Please verify your email before signing in.");
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          avatarUrl: user.avatarUrl || null,
          image: user.image || null,
          sessionVersion: user.sessionVersion ?? 0,
          guestSessionId: isValidGuestSessionId(credentials.guestSessionId) ? credentials.guestSessionId : null
        };
      }
    })
  ],
  pages: {
    signIn: "/login"
  },
  callbacks: {
    async signIn({ user }) {
      if (user?.id && user?.role !== "ADMIN" && user?.guestSessionId && !user?.skipCartMerge) {
        await mergeGuestCartIntoUserCart(user.id, user.guestSessionId);
      }

      return true;
    },
    async jwt({ token, user, trigger }) {
      if (user) {
        token.userId = user.id;
        token.role = user.role;
        token.email = user.email;
        token.name = user.name;
        token.avatarUrl = user.avatarUrl || user.image || null;
        token.sessionVersion = user.sessionVersion ?? 0;
        token.checkedAt = Date.now();
        return token;
      }

      const isDue = !token.checkedAt || Date.now() - token.checkedAt > SESSION_RECHECK_MS;

      // Re-read the user so role changes, deletion, and password changes revoke
      // old sessions. The client-sent update payload is never trusted: an
      // "update" (e.g. after an avatar upload) just forces a fresh read.
      if (token.userId && (isDue || trigger === "update")) {
        const current = await loadSessionUser(token.userId);

        // Throwing makes NextAuth clear the session cookie.
        if (!current || (current.sessionVersion ?? 0) !== (token.sessionVersion ?? 0)) {
          throw new Error("Session revoked.");
        }

        token.role = current.role;
        token.email = current.email;
        token.name = current.name;
        token.avatarUrl = current.avatarUrl || current.image || null;
        token.checkedAt = Date.now();
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.userId;
        session.user.role = token.role;
        session.user.email = token.email;
        session.user.name = token.name;
        session.user.avatarUrl = token.avatarUrl || null;
      }

      return session;
    }
  },
  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true
};

export function auth() {
  return getServerSession(authOptions);
}
