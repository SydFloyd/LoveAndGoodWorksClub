import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export function getClientIp(headers: Headers, onVercel = process.env.VERCEL === "1") {
  // Only use the address supplied by the trusted ingress. Other deployments share a fallback bucket.
  const ip = onVercel ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  return ip && isIP(ip) ? ip : "unknown";
}

export function hashIdentifier(value: string, secret = process.env.BETTER_AUTH_SECRET) {
  if (!secret) throw new Error("Request privacy settings are unavailable.");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function isSameOriginWrite(headers: Headers, siteUrl = process.env.BETTER_AUTH_URL) {
  const site = headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  for (const name of ["sec-purpose", "purpose"]) {
    if (/\bprefetch\b/i.test(headers.get(name) ?? "")) return false;
  }
  const expected = siteUrl && URL.parse(siteUrl)?.origin;
  return Boolean(expected && expected !== "null" && headers.get("origin") === expected);
}

export async function readBoundedJson(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length")) > maxBytes) return { status: 413 } as const;
  if (!request.body) return { status: 400 } as const;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > maxBytes) {
        await reader.cancel();
        return { status: 413 } as const;
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
    return { status: 200, body } as const;
  } catch {
    return { status: 400 } as const;
  } finally {
    reader.releaseLock();
  }
}
