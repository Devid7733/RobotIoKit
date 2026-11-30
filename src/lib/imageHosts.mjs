// Remote image hosts that the Next.js image optimizer may fetch from.
//
// Kept as a plain .mjs module (no "@/" imports) so next.config.mjs can import
// the same list. Allowing every host ("**") would turn /_next/image into an
// open proxy that fetches arbitrary URLs from the server.
//
// Images from any other host (e.g. admin-entered supplier URLs, placehold.co
// seed placeholders, which serve SVG) still render: components pass
// `unoptimized` for them, so the browser loads them directly instead.
export const OPTIMIZED_IMAGE_HOSTS = [
  "**.public.blob.vercel-storage.com", // Vercel Blob: admin media uploads and avatars
  "images.unsplash.com"
];

export const imageRemotePatterns = OPTIMIZED_IMAGE_HOSTS.map((hostname) => ({
  protocol: "https",
  hostname
}));

function matchesHost(hostname, pattern) {
  if (pattern.startsWith("**.")) {
    return hostname.endsWith(pattern.slice(2));
  }
  return hostname === pattern;
}

/** True when next/image can optimize this src; false means render it with `unoptimized`. */
export function isOptimizableImageUrl(src) {
  if (typeof src !== "string" || !src) {
    return false;
  }

  if (src.startsWith("/") && !src.startsWith("//")) {
    return true;
  }

  try {
    const url = new URL(src);
    return url.protocol === "https:" && OPTIMIZED_IMAGE_HOSTS.some((pattern) => matchesHost(url.hostname, pattern));
  } catch {
    return false;
  }
}
