import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import { getClientIp, rateLimit } from "@/lib/rateLimit";

const handler = NextAuth(authOptions);

// Only POSTs (sign-in, sign-out, session updates) are limited here. GETs such as
// /api/auth/session are polled by every page and must not trip the limiter.
// Credential guessing is additionally limited per email inside authorize().
async function rateLimitedPost(req, ctx) {
  if (!(await rateLimit(`nextauth:ip:${getClientIp(req)}`, { limit: 30, windowMs: 60_000 }))) {
    return new Response(JSON.stringify({ error: "Too many requests" }), {
      status: 429,
      headers: { "Content-Type": "application/json" }
    });
  }

  return handler(req, ctx);
}

export { handler as GET, rateLimitedPost as POST };
