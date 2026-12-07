"use server";

import { inTransaction } from "@/lib/transaction";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { identity, requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendInvitation, validInvitation, type Delivery } from "@/lib/invitations";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hashIdentifier } from "@/lib/request";

const name = z.string().trim().min(1).max(80);
const application = z.object({
  first: name,
  last: name,
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  birthday: z.union([z.literal(""), z.iso.date()]),
});

export async function requestMembership(_: { done: boolean; message: string }, form: FormData) {
  const parsed = application.safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.birthday > new Date().toISOString().slice(0, 10)) {
    return {
      done: false,
      message: "Check your name, email address, and birthday if you included one.",
    };
  }
  const { first, last, email, birthday } = parsed.data;
  const h = await headers();
  const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "local";
  const limit = await enforceRateLimit({
    action: "membership-request",
    identifier: hashIdentifier(ip),
    limit: 15,
    windowSeconds: 3600,
  });
  if (!limit.allowed)
    return { done: false, message: "Too many requests. Please try again in an hour." };
  await inTransaction(sql, async (tx) => {
    await tx`insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (${randomUUID()}, ${first + " " + last}, ${email}, false, now(), now()) on conflict (email) do nothing`;
    await tx`insert into members (user_id, first_name, last_name, birthday)
      select id, ${first}, ${last}, ${birthday || null} from "user" where email = ${email}
      on conflict (user_id) do nothing`;
  });
  return {
    done: true,
    message:
      "An administrator reviews new requests. When yours is approved, look for an invitation in your email.",
  };
}

const deliveryMessages: Record<Delivery, string> = {
  sent: "Check your inbox for a fresh sign-in link.",
  recent: "A link was requested recently. Check your inbox or try again in a minute.",
  "member-limit": "You’ve reached today’s email limit. Try again tomorrow.",
  "club-limit": "The club’s email allowance is in use. Try again later or contact the club.",
  failed: "We couldn’t confirm delivery. Check your inbox, then try again in a minute if needed.",
  unavailable: "This invitation is unavailable. Contact the club for help.",
  already: "Your membership is already approved.",
};

export type InvitationState = { canRenew: boolean; message: string };
export async function useInvitation(_: InvitationState, form: FormData): Promise<InvitationState> {
  const token = form.get("token");
  if (!validInvitation(token)) return { canRenew: false, message: deliveryMessages.unavailable };
  if (form.get("intent") === "renew") {
    const result = await sendInvitation(sql, { kind: "renew", token });
    return { canRenew: result !== "unavailable", message: deliveryMessages[result] };
  }
  const result = await identity().api.acceptClubInvitation({
    headers: await headers(),
    body: { token },
  });
  if (result.status === "accepted") redirect("/account");
  if (result.status === "renew")
    return {
      canRenew: true,
      message: "This link has expired or has already been used. Your membership is still approved.",
    };
  return { canRenew: false, message: deliveryMessages.unavailable };
}

export async function sendMySetupLink() {
  const account = await requireMember();
  return deliveryMessages[await sendInvitation(sql, { kind: "send", memberId: account.id })];
}

export async function signOut() {
  await identity().api.signOut({ headers: await headers() });
  redirect("/");
}
