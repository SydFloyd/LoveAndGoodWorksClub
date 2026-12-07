"use server";

import { isAPIError } from "better-auth/api";
import { saveMemberPassword } from "@/lib/member-password";
import { maxPasswordLength, passwordHint, validNewPassword } from "@/lib/password-policy";
import { inTransaction } from "@/lib/transaction";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { identity, requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  inspectInvitation,
  sendInvitation,
  validInvitation,
  type Delivery,
} from "@/lib/invitations";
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

export type InvitationState = {
  step: "open" | "password" | "renew";
  message: string;
  email?: string;
  hasPassword?: boolean;
};

const unavailable: InvitationState = { step: "open", message: deliveryMessages.unavailable };
const expired: InvitationState = {
  step: "renew",
  message: "This link has expired or has already been used. Your membership is still approved.",
};

export async function useInvitation(_: InvitationState, form: FormData): Promise<InvitationState> {
  const token = form.get("token");
  if (!validInvitation(token)) return unavailable;
  const intent = form.get("intent");
  if (intent === "renew") {
    const result = await sendInvitation(sql, { kind: "renew", token });
    return result === "unavailable"
      ? unavailable
      : { step: "renew", message: deliveryMessages[result] };
  }
  const ticket = await inspectInvitation(sql, token);
  if (!ticket) return unavailable;
  if (!ticket.active) return expired;
  const setup: InvitationState = {
    step: "password",
    message: "",
    email: ticket.email,
    hasPassword: ticket.has_password,
  };
  if (intent !== "save" && intent !== "skip") return setup;
  const newPassword = intent === "save" ? form.get("newPassword") : undefined;
  if (newPassword !== undefined && !validNewPassword(newPassword))
    return { ...setup, message: passwordHint };
  const result = await identity().api.acceptClubInvitation({
    headers: await headers(),
    body: { token, newPassword },
  });
  if (result.status === "accepted")
    redirect(intent === "save" ? "/prayer?password=saved" : "/account");
  return result.status === "renew" ? expired : unavailable;
}

export async function signInWithPassword(_: { email: string; message: string }, form: FormData) {
  const input = form.get("email");
  const email = typeof input === "string" ? input.trim().toLowerCase() : "";
  const password = form.get("password");
  const invalid = { email, message: "We couldn’t sign you in. Check your email and password." };
  if (
    !z.email().max(254).safeParse(email).success ||
    typeof password !== "string" ||
    !password ||
    password.length > maxPasswordLength
  )
    return invalid;
  const h = await headers();
  const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "local";
  const limits = await Promise.all([
    enforceRateLimit({
      action: "password-signin-ip",
      identifier: hashIdentifier(ip),
      limit: 60,
      windowSeconds: 900,
    }),
    enforceRateLimit({
      action: "password-signin-email",
      identifier: hashIdentifier(email),
      limit: 12,
      windowSeconds: 900,
    }),
  ]);
  if (limits.some((limit) => !limit.allowed))
    return { email, message: "Too many sign-in attempts. Please try again in 15 minutes." };
  try {
    await identity().api.signInEmail({ headers: h, body: { email, password } });
  } catch (err) {
    if (isAPIError(err) && err.statusCode < 500) return invalid;
    return { email, message: "Sign-in is temporarily unavailable. Please try again shortly." };
  }
  redirect("/prayer");
}

export async function setInitialPassword(_: string, form: FormData) {
  const member = await requireMember();
  const password = form.get("newPassword");
  if (!validNewPassword(password)) return passwordHint;
  const saved = await inTransaction(sql, async (tx) => {
    const [approved] =
      await tx`select from members where user_id = ${member.id} and status = 'approved' for update`;
    return approved && (await saveMemberPassword(tx, member.id, password, "initial"));
  });
  if (!saved)
    return "We couldn’t set a first password. Open your private approval email to reset it.";
  redirect("/prayer?password=saved");
}

export async function sendMySetupLink() {
  const account = await requireMember();
  return deliveryMessages[await sendInvitation(sql, { kind: "send", memberId: account.id })];
}

export async function signOut() {
  await identity().api.signOut({ headers: await headers() });
  redirect("/");
}
