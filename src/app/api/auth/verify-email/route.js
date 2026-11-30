import { NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import { getClientIp, rateLimitAll, tooManyRequestsResponse } from "@/lib/rateLimit";
import { isValidGuestSessionId } from "@/lib/cartSession";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth";
import { verifyEmailOtp } from "@/modules/auth/auth.service";
import { mergeGuestCartIntoUserCart } from "@/modules/cart/cart.service";

function useSecureSessionCookie() {
  return Boolean(process.env.NEXTAUTH_URL?.startsWith("https://") || process.env.VERCEL);
}

async function createSessionToken(user) {
  return encode({
    secret: process.env.NEXTAUTH_SECRET,
    maxAge: SESSION_MAX_AGE_SECONDS,
    token: {
      sub: user.id,
      userId: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl || user.image || null,
      sessionVersion: user.sessionVersion ?? 0,
      checkedAt: Date.now()
    }
  });
}

function setSessionCookie(response, sessionToken) {
  const secure = useSecureSessionCookie();

  response.cookies.set({
    name: secure ? "__Secure-next-auth.session-token" : "next-auth.session-token",
    value: sessionToken,
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS
  });
}

export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const email = String(body?.email || "").trim().toLowerCase();
  const allowed = await rateLimitAll([
    { key: `verify-email:ip:${getClientIp(request)}`, limit: 10, windowMs: 60_000 },
    { key: `verify-email:email:${email}`, limit: 10, windowMs: 15 * 60_000 }
  ]);

  if (!allowed) {
    return tooManyRequestsResponse(NextResponse);
  }

  try {
    const result = await verifyEmailOtp(body);

    if (isValidGuestSessionId(body?.guestSessionId) && result.user.role !== "ADMIN") {
      await mergeGuestCartIntoUserCart(result.user.id, body.guestSessionId);
    }

    const response = NextResponse.json({
      ok: true,
      message: "Email verified successfully.",
      data: {
        email: result.user.email,
        emailVerified: true,
        signedIn: true
      }
    });
    const sessionToken = await createSessionToken(result.user);
    setSessionCookie(response, sessionToken);

    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to verify email.";
    const status = message.includes("Too many")
      ? 429
      : message.includes("expired. Please")
        ? 410
        : message.includes("required")
          ? 400
          : 422;

    return NextResponse.json({ ok: false, message }, { status });
  }
}
