const SAFE_HOST_RE =
  /^(?:[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*|\[[0-9a-fA-F:]+\])(?::\d{1,5})?$/;

/**
 * Resolves a safe absolute redirect origin using APP_URL if configured,
 * otherwise validating the direct HTTP Host header (never trusting X-Forwarded-Host)
 * and falling back to nextUrlOrigin so loopback/LAN origins never bounce to localhost.
 */
export function resolveSafeRequestOrigin(
  hostHeader: string | null | undefined,
  nextUrlProtocol: string,
  nextUrlOrigin: string,
  appUrlOverride: string | undefined = process.env.APP_URL,
): string {
  const configured = appUrlOverride?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through if APP_URL is malformed
    }
  }

  const rawHost = hostHeader?.trim();
  const proto = nextUrlProtocol === "https:" ? "https:" : "http:";
  if (rawHost && SAFE_HOST_RE.test(rawHost)) {
    try {
      return new URL(`${proto}//${rawHost}`).origin;
    } catch {
      // Fall through to nextUrlOrigin
    }
  }

  return nextUrlOrigin;
}
