import { cookies } from "next/headers";

export const CART_COOKIE_NAME = "robotiokit_cart_session";

const GUEST_SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Guest cart ids are always server-generated UUIDs. Anything else (notably the
 * `user:<id>` ids used for signed-in carts) must never be accepted from a
 * client, or a forged cookie/body value could reach another user's cart.
 */
export function isValidGuestSessionId(value) {
  return typeof value === "string" && GUEST_SESSION_ID_PATTERN.test(value);
}

function createSessionId() {
  return crypto.randomUUID();
}

export async function getOrCreateCartSessionId() {
  const cookieStore = await cookies();
  let sessionId = cookieStore.get(CART_COOKIE_NAME)?.value;

  if (!isValidGuestSessionId(sessionId)) {
    sessionId = createSessionId();
    cookieStore.set(CART_COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30
    });
  }

  return sessionId;
}

function getUserCartSessionId(userId) {
  return `user:${userId}`;
}

export { getUserCartSessionId };
