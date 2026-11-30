// Only same-site relative paths are allowed as post-login redirects; callbackUrl
// is user-controlled, so anything else would be an open-redirect vector.
// Browsers treat "\" like "/", so "/\evil.com" behaves like "//evil.com".
export function sanitizeCallbackUrl(value) {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return "";
  }

  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) {
    return "";
  }

  try {
    const base = "https://robotiokit.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) {
      return "";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "";
  }
}
