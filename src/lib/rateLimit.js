import prisma from "@/lib/prisma";

const DEFAULT_LIMIT = 10;
const DEFAULT_WINDOW_MS = 60_000;

/**
 * Best-effort client IP for rate-limit keys.
 *
 * Client-supplied headers are spoofable, so only headers set by the hosting
 * platform are trusted. On Vercel, `x-real-ip` is set by the edge network and
 * cannot be overridden by the client. Elsewhere, the last `x-forwarded-for`
 * entry is the one appended by the nearest proxy (the first entry is whatever
 * the client sent). Per-account keys (e.g. `login:<email>`) should be combined
 * with IP keys so a rotating IP cannot bypass the limit.
 */
export function getClientIp(request) {
  const headers = request.headers;
  const get = (name) => (typeof headers.get === "function" ? headers.get(name) : headers[name]);

  if (process.env.VERCEL) {
    const vercelIp = get("x-real-ip") || get("x-vercel-forwarded-for");
    if (vercelIp) {
      return String(vercelIp).split(",")[0].trim();
    }
  }

  const forwardedFor = get("x-forwarded-for");
  if (forwardedFor) {
    const parts = String(forwardedFor).split(",").map((part) => part.trim()).filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  return get("x-real-ip") || "unknown";
}

async function incrementWindow(key, windowMs) {
  const now = new Date();

  // Start a fresh window if the previous one has expired.
  await prisma.rateLimit.deleteMany({ where: { key, resetAt: { lte: now } } });

  try {
    return await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, resetAt: new Date(now.getTime() + windowMs) },
      update: { count: { increment: 1 } }
    });
  } catch (error) {
    // Two concurrent first requests can race on create; the loser just increments.
    if (error?.code === "P2002") {
      return prisma.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
    }
    throw error;
  }
}

function pruneExpiredOccasionally() {
  if (Math.random() < 0.01) {
    prisma.rateLimit
      .deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 60 * 60 * 1000) } } })
      .catch(() => {});
  }
}

/**
 * Fixed-window rate limiter backed by the database so the count is shared
 * across serverless instances. Resolves to true when the request is allowed.
 *
 * Fails open (allows the request) if the database is unavailable, so a
 * limiter outage never locks every user out.
 */
export async function rateLimit(key, { limit = DEFAULT_LIMIT, windowMs = DEFAULT_WINDOW_MS } = {}) {
  try {
    const entry = await incrementWindow(String(key).slice(0, 255), windowMs);
    pruneExpiredOccasionally();
    return entry.count <= limit;
  } catch (error) {
    console.error("Rate limiter unavailable; allowing request.", error);
    return true;
  }
}

/** Resolves to true only if every key is within its limit. */
export async function rateLimitAll(checks) {
  const results = await Promise.all(checks.map(({ key, ...options }) => rateLimit(key, options)));
  return results.every(Boolean);
}

export function tooManyRequestsResponse(NextResponse) {
  return NextResponse.json(
    { ok: false, message: "Too many requests. Please try again later." },
    { status: 429 }
  );
}
