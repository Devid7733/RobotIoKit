import { NextResponse } from "next/server";
import { getClientIp, rateLimit, tooManyRequestsResponse } from "@/lib/rateLimit";
import { registerUser } from "@/modules/auth/auth.service";

// Validation errors from the auth service are plain Errors with user-facing
// messages; anything else (database, network) may carry internal details.
function isUserFacingError(error) {
  return error instanceof Error && error.constructor === Error && !("code" in error);
}

export async function POST(request) {
  if (!(await rateLimit(`register:ip:${getClientIp(request)}`, { limit: 5, windowMs: 15 * 60_000 }))) {
    return tooManyRequestsResponse(NextResponse);
  }

  try {
    const { user, expiresAt, emailSent } = await registerUser(await request.json());

    return NextResponse.json(
      {
        ok: true,
        message: emailSent
          ? "Account created. Please verify your email."
          : "Account created, but the verification email could not be sent. Please request a new code.",
        data: {
          id: user.id,
          email: user.email,
          name: user.name,
          emailVerified: Boolean(user.emailVerified),
          otpExpiresAt: expiresAt ? expiresAt.toISOString() : null
        }
      },
      { status: 201 }
    );
  } catch (error) {
    if (!isUserFacingError(error)) {
      console.error("Registration failed", error);
      return NextResponse.json({ ok: false, message: "Unable to register. Please try again." }, { status: 500 });
    }

    const status = error.message.includes("already exists") ? 409 : 400;
    return NextResponse.json({ ok: false, message: error.message }, { status });
  }
}
