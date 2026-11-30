import { NextResponse } from "next/server";
import { getClientIp, rateLimitAll, tooManyRequestsResponse } from "@/lib/rateLimit";
import { requestPasswordReset } from "@/modules/auth/auth.service";

const GENERIC_MESSAGE = "If an account exists, we sent a password reset code.";

export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const email = String(body?.email || "").trim().toLowerCase();
  const allowed = await rateLimitAll([
    { key: `forgot-password:ip:${getClientIp(request)}`, limit: 10, windowMs: 15 * 60_000 },
    { key: `forgot-password:email:${email}`, limit: 5, windowMs: 60 * 60_000 }
  ]);

  if (!allowed) {
    return tooManyRequestsResponse(NextResponse);
  }

  try {
    const result = await requestPasswordReset(body);

    return NextResponse.json({
      ok: true,
      message: result.message || GENERIC_MESSAGE
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to request password reset.";

    if (message.includes("required")) {
      return NextResponse.json({ ok: false, message }, { status: 400 });
    }

    console.error("Unable to send password reset email", error);
    return NextResponse.json({ ok: true, message: GENERIC_MESSAGE });
  }
}
