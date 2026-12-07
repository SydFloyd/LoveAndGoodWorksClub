"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { currentAccount, identity } from "@/lib/auth";
import { sql } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hashIdentifier } from "@/lib/request";

export type EntryState = { email: string; sent: boolean; message: string };

export async function enterAccount(previous: EntryState, form: FormData): Promise<EntryState> {
  const email = z
    .email()
    .max(254)
    .safeParse(
      String(form.get("email") ?? "")
        .trim()
        .toLowerCase(),
    );
  if (!email.success) return { email: "", sent: false, message: "Enter a valid email address." };
  const address = email.data;
  const requestHeaders = await headers();
  const verify = form.get("intent") === "verify";
  const code = String(form.get("code") ?? "").trim();
  if (verify && !/^\d{6}$/.test(code))
    return { email: address, sent: true, message: "Enter the six-digit code." };
  const ip =
    requestHeaders.get("x-vercel-forwarded-for") ??
    requestHeaders.get("x-forwarded-for") ??
    "local";
  try {
    const limits = await Promise.all([
      enforceRateLimit({
        action: verify ? "verify-email" : "send-code",
        identifier: hashIdentifier(address),
        limit: verify ? 12 : 5,
        windowSeconds: 900,
      }),
      enforceRateLimit({
        action: verify ? "verify-ip" : "send-ip",
        identifier: hashIdentifier(ip),
        limit: verify ? 60 : 20,
        windowSeconds: 900,
      }),
    ]);
    if (limits.some((limit) => !limit.allowed)) {
      return {
        email: address,
        sent: previous.sent,
        message: "Too many attempts. Please try again in 15 minutes.",
      };
    }
    if (!verify) {
      await identity().api.sendVerificationOTP({
        body: { email: address, type: "sign-in" },
        headers: requestHeaders,
      });
      return {
        email: address,
        sent: true,
        message: "A new code is on its way. It expires in 10 minutes.",
      };
    }
    await identity().api.signInEmailOTP({
      body: { email: address, otp: code },
      headers: requestHeaders,
    });
  } catch {
    return {
      email: address,
      sent: verify || previous.sent,
      message: verify
        ? "We couldn’t confirm that code. Try again or request a new one."
        : "We couldn’t send the email. Please try again later or contact a club administrator.",
    };
  }
  redirect("/account");
}

export async function completeProfile(_: string, form: FormData) {
  const account = await currentAccount();
  if (!account) redirect("/account");
  const name = z.string().trim().min(1).max(80);
  const parsed = z
    .object({
      first: name,
      last: name,
      birthday: z.union([z.literal(""), z.iso.date()]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.birthday > new Date().toISOString().slice(0, 10)) {
    return "Enter your first and last name, and check the birthday if you included one.";
  }
  const { first, last, birthday } = parsed.data;
  const admin = account.email.toLowerCase() === process.env.CLUB_ADMIN_EMAIL?.trim().toLowerCase();
  await sql`
    insert into members (user_id, first_name, last_name, birthday, status, is_admin)
    values (${account.id}, ${first}, ${last}, ${birthday || null}, ${admin ? "approved" : "pending"}, ${admin})
    on conflict (user_id) do nothing
  `;
  refresh();
  redirect("/account");
}

export async function signOut() {
  await identity().api.signOut({ headers: await headers() });
  redirect("/");
}
