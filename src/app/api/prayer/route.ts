import { currentAccount } from "@/lib/auth";
import { createPrayerRequest } from "@/lib/data";
import { getClientIp, hashIdentifier, isSameOriginWrite, readBoundedJson } from "@/lib/request";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prayerRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  if (!isSameOriginWrite(request.headers)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const account = await currentAccount();
    if (account?.profile?.status !== "approved") {
      return Response.json({ error: "Approved membership required." }, { status: account ? 403 : 401 });
    }

    const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (mediaType !== "application/json") {
      return Response.json({ error: "JSON required." }, { status: 415 });
    }
    const input = await readBoundedJson(request, 32 * 1024);
    if (input.status === 413) {
      return Response.json({ error: "Prayer request is too large." }, { status: 413 });
    }
    const parsed = prayerRequestSchema.safeParse(input.status === 200 ? input.body : null);
    if (!parsed.success) {
      return Response.json({ ok: false, error: "Invalid prayer request." }, { status: 400 });
    }

    const rateLimit = await enforceRateLimit({
      action: "prayer-submit",
      identifier: hashIdentifier(account.id),
      limit: 4,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.allowed) {
      return Response.json(
        {
          ok: false,
          error: "Too many submissions. Please try again later.",
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
      );
    }

    const { requesterName, requesterEmail, requestText } = parsed.data;
    await createPrayerRequest({
      requesterName,
      requesterEmail,
      isAnonymous: !requesterName && !requesterEmail,
      requestText,
      submittedIpHash: hashIdentifier(getClientIp(request.headers)),
    });

    return Response.json({
      ok: true,
      message: "Your request has been received and will be reviewed privately.",
    });
  } catch {
    return Response.json({ error: "Prayer requests are temporarily unavailable." }, { status: 503 });
  }
}
