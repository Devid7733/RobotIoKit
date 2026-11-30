import { NextResponse } from "next/server";
import { getClientIp, rateLimitAll, tooManyRequestsResponse } from "@/lib/rateLimit";
import { resendEmailOtp } from "@/modules/auth/auth.service";

export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const email = String(body?.email || "").trim().toLowerCase();
  const allowed = await rateLimitAll([
    { key: `resend-otp:ip:${getClientIp(request)}`, limit: 10, windowMs: 15 * 60_000 },
    { key: `resend-otp:email:${email}`, limit: 5, windowMs: 60 * 60_000 }
  ]);

  if (!allowed) {
    return tooManyRequestsResponse(NextResponse);
  }

  try {
    const result = await resendEmailOtp(body);

    return NextResponse.json({
      ok: true,
      message: "If this email is waiting for verification, a new code has been sent.",
      data: {
        alreadyVerified: false,
        otpExpiresAt: result.expiresAt ? result.expiresAt.toISOString() : null
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to resend verification code.";
    const status = message.includes("wait") ? 429 : message.includes("required") ? 400 : 422;

    return NextResponse.json({ ok: false, message }, { status });
  }
}
