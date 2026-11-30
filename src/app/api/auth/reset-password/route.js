import { NextResponse } from "next/server";
import { getClientIp, rateLimitAll, tooManyRequestsResponse } from "@/lib/rateLimit";
import { resetPassword } from "@/modules/auth/auth.service";

export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const email = String(body?.email || "").trim().toLowerCase();
  const allowed = await rateLimitAll([
    { key: `reset-password:ip:${getClientIp(request)}`, limit: 10, windowMs: 15 * 60_000 },
    { key: `reset-password:email:${email}`, limit: 10, windowMs: 60 * 60_000 }
  ]);

  if (!allowed) {
    return tooManyRequestsResponse(NextResponse);
  }

  try {
    const result = await resetPassword(body);

    return NextResponse.json({
      ok: true,
      message: result.message
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to reset password.";
    const status = message.includes("Too many")
      ? 429
      : message.includes("required") || message.includes("Password must")
        ? 400
        : 422;

    return NextResponse.json({ ok: false, message }, { status });
  }
}
