import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import config from "../next.config.ts";
import robots from "../src/app/robots.ts";
import { inspectInvitation, redeemInvitation, sendInvitation, validInvitation } from "../src/lib/invitations.ts";
import { isPrayerPdf, maxPrayerPdfBytes } from "../src/lib/prayer-pdf.ts";
import { enforceRateLimit } from "../src/lib/rate-limit.ts";
import { getClientIp, hashIdentifier, isSameOriginWrite, readBoundedJson } from "../src/lib/request.ts";
import { adminResourceSchema, prayerRequestSchema, prayerReviewRedirect } from "../src/lib/validation.ts";

test("security headers, private path overrides, and private crawler rules", async () => {
  const rules = await config.headers();
  const [global, ...overrides] = rules;
  const headers = (rule) => Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
  assert.equal(global.source, "/:path*");
  assert.deepEqual(headers(global), {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    "Cross-Origin-Opener-Policy": "same-origin",
  });
  const privatePaths = ["/admin", "/api", "/account", "/prayer", "/calendar", "/resources"];
  for (const path of privatePaths) {
    assert.deepEqual(headers(overrides.find((rule) => rule.source === `${path}/:path*`)), {
      "Cache-Control": "no-store",
    });
  }
  assert.equal(headers(overrides.find((rule) => rule.source === "/account/invitation"))["Referrer-Policy"], "no-referrer");
  assert.equal(headers(overrides.find((rule) => rule.source === "/prayer/:date/pdf"))["Cache-Control"], "private, no-store");
  assert.deepEqual(robots().rules, { userAgent: "*", allow: "/", disallow: [...privatePaths, "/gate"] });
  assert.equal(config.experimental.serverActions.bodySizeLimit, "4mb");
  assert.ok(config.turbopack.root);
});

test("review redirects retain filters on the exact review path", () => {
  assert.equal(
    prayerReviewRedirect("/admin/prayer?pending=1&name=Jane+Doe&page=2", "updated", "1"),
    "/admin/prayer?pending=1&name=Jane+Doe&page=2&updated=1",
  );
  for (const target of [
    "//example.net", "https://example.net", "/\\example.net", "/admin/prayer-other",
    "/admin/prayer/../../account", "/admin/prayer%3Fpending=1", "/admin/prayer\r\n?pending=1",
  ]) {
    assert.equal(prayerReviewRedirect(target, "updated", "1"), "/admin/prayer?updated=1", target);
  }
});

test("resource links allow only HTTP and HTTPS", () => {
  for (const [url, valid] of [
    ["https://example.org/book", true], ["http://example.org/book", true],
    ["//example.org/book", false], ["javascript:void(0)", false], ["data:text/plain,test", false],
  ]) {
    assert.equal(adminResourceSchema.safeParse({ category: "BOOK", title: "Book", url }).success, valid);
  }
});

test("prayer PDF uploads enforce the byte signature and size cap", () => {
  assert.equal(isPrayerPdf(Buffer.from("%PDF-1.7\n")), true);
  assert.equal(isPrayerPdf(Buffer.from("%PDF-2.0\r\n")), true);
  for (const data of ["", "%PDF-", "%PDF-1.7", "%PDF-1.7X", "%PDF-9.9\n", " %PDF-1.7\n", "<html>"]) {
    assert.equal(isPrayerPdf(Buffer.from(data)), false, JSON.stringify(data));
  }
  const maxSize = Buffer.alloc(maxPrayerPdfBytes);
  maxSize.write("%PDF-1.7\n");
  assert.equal(isPrayerPdf(maxSize), true);
  assert.equal(isPrayerPdf(Buffer.concat([maxSize, Buffer.alloc(1)])), false);
});

test("writes require the configured origin and reject prefetch metadata", () => {
  const site = "https://club.example.org";
  assert.equal(isSameOriginWrite(new Headers({ origin: site }), site), true);
  assert.equal(isSameOriginWrite(new Headers({ origin: site, "sec-fetch-site": "same-origin" }), site), true);
  for (const headers of [
    {}, { origin: "null", "sec-fetch-site": "same-origin" }, { origin: `http://${new URL(site).host}` },
    { origin: `${site}:8443` }, { origin: "https://other.example.org" },
    { origin: site, "sec-fetch-site": "same-site" }, { origin: site, "sec-purpose": "prefetch;prerender" },
    { origin: site, purpose: "prefetch" },
  ]) {
    assert.equal(isSameOriginWrite(new Headers(headers), site), false, JSON.stringify(headers));
  }
});

test("private identifiers are keyed and proxy IPs are accepted only from trusted ingress", () => {
  const forwarded = new Headers({ "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.2" });
  assert.equal(getClientIp(forwarded, true), "unknown");
  forwarded.set("x-vercel-forwarded-for", "198.51.100.1, 198.51.100.2");
  assert.equal(getClientIp(forwarded, true), "unknown");
  forwarded.set("x-vercel-forwarded-for", "2001:db8::1");
  assert.equal(getClientIp(forwarded, false), "unknown");
  assert.equal(getClientIp(forwarded, true), "2001:db8::1");

  const email = "person@example.org";
  const digest = hashIdentifier(email, "fixture-key");
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(digest, hashIdentifier(email, "fixture-key"));
  assert.notEqual(digest, hashIdentifier(email, "different-key"));
  assert.notEqual(digest, createHash("sha256").update(email).digest("hex"));
  assert.throws(() => hashIdentifier(email, ""));
});

test("prayer body parsing caps streamed bytes and rejects malformed input", async () => {
  const request = (body, headers) => new Request("https://club.example.org/api/prayer", {
    method: "POST", body, headers, duplex: "half",
  });
  const json = '{"requestText":"A private request"}';
  assert.deepEqual(await readBoundedJson(request(json), json.length), {
    status: 200, body: { requestText: "A private request" },
  });
  assert.equal((await readBoundedJson(request("{}", { "content-length": "200" }), 10)).status, 413);
  const encoder = new TextEncoder();
  const oversized = new ReadableStream({ start(controller) {
    controller.enqueue(encoder.encode("12345"));
    controller.enqueue(encoder.encode("6789"));
    controller.close();
  } });
  assert.equal((await readBoundedJson(request(oversized), 8)).status, 413);
  assert.equal((await readBoundedJson(request('{"broken"'), 32)).status, 400);
  assert.equal(prayerRequestSchema.safeParse({ requestText: "Private\0request" }).success, false);
});

const token = Buffer.alloc(32, 1).toString("base64url");
const digest = createHash("sha256").update(token).digest("hex");

test("invalid invitations do not query the database", async () => {
  const db = () => assert.fail("Unexpected database query");
  db.begin = db;
  assert.equal(validInvitation(token), true);
  for (const invalid of ["", "person@example.org", `${token}=`, `${token}\n`]) {
    assert.equal(validInvitation(invalid), false);
    assert.equal(await inspectInvitation(db, invalid), undefined);
    assert.deepEqual(await redeemInvitation(db, invalid), { status: "unavailable" });
    assert.equal(await sendInvitation(db, { kind: "renew", token: invalid }), "unavailable");
  }
});

test("only a matching invitation digest returns account details", async () => {
  const details = { active: true, email: "person@example.org", has_password: true };
  const query = (row) => async (_, value) => {
    assert.equal(value, digest);
    return row ? [row] : [];
  };
  assert.equal(await inspectInvitation(query(), token), undefined);
  assert.equal(await inspectInvitation(query({ ...details, digest: "00".repeat(32) }), token), undefined);
  assert.equal(await inspectInvitation(query({ ...details, digest: "short" }), token), undefined);
  assert.deepEqual(await inspectInvitation(query({ ...details, digest }), token), details);
});

test("mismatched renewal and stale redemption cannot write or spend mail quota", async () => {
  function database(results) {
    return { begin: (run) => run(async ([query]) => {
      assert.match(query.trimStart(), /^select/);
      assert.ok(results.length, "Unexpected query");
      return results.shift();
    }) };
  }
  const member = { user_id: "member", digest };
  const mismatched = { ...member, digest: "00".repeat(32) };
  assert.equal(await sendInvitation(database([[], [mismatched]]), { kind: "renew", token }), "unavailable");
  assert.deepEqual(await redeemInvitation(database([[mismatched]]), token), { status: "unavailable" });
  assert.deepEqual(await redeemInvitation(database([[member], []]), token), { status: "unavailable" });
  assert.deepEqual(await redeemInvitation(database([[member], [{ active: false }]]), token), { status: "renew" });
});

test("rate limits permit the last attempt, deny excess, and reset at the next window", async (t) => {
  const usage = new Map();
  const params = { action: "unit-test", identifier: "member", limit: 2, windowSeconds: 60 };
  const clock = t.mock.method(Date, "now", () => 65_000);
  const db = async (query, action, identifier, window, limit) => {
    assert.match(query.join("?"), /on conflict \(action, identifier, window_start\)/);
    const key = JSON.stringify([action, identifier, window]);
    const count = Math.min(usage.get(key) ?? 0, limit) + 1;
    usage.set(key, count);
    return [{ request_count: count }];
  };
  assert.deepEqual(await enforceRateLimit(params, db), { allowed: true, remaining: 1, retryAfterSeconds: 55 });
  assert.deepEqual(await enforceRateLimit(params, db), { allowed: true, remaining: 0, retryAfterSeconds: 55 });
  assert.deepEqual(await enforceRateLimit(params, db), { allowed: false, remaining: 0, retryAfterSeconds: 55 });
  await assert.rejects(enforceRateLimit(params, async () => []), /Could not record/);
  clock.mock.mockImplementation(() => 120_000);
  assert.deepEqual(await enforceRateLimit(params, db), { allowed: true, remaining: 1, retryAfterSeconds: 60 });
});
