// The address the visitor is actually using (for example https://yourdomain.com), read from the request.
// This means the YouTube connection never depends on a setting that might still say "localhost".
export function originFromHeaders(get: (name: string) => string | null): string {
  const host = (get("x-forwarded-host") ?? get("host") ?? "localhost:3000").split(",")[0].trim();
  const protoHeader = get("x-forwarded-proto")?.split(",")[0].trim();
  const proto = protoHeader || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
