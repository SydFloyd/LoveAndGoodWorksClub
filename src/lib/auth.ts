import { betterAuth } from "better-auth";
import { getSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Pool } from "pg";
import { cache } from "react";
import { sql } from "@/lib/db";

function configureAuth() {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL, DATABASE_URL } = process.env;
  if (!BETTER_AUTH_SECRET || !BETTER_AUTH_URL || !DATABASE_URL) {
    throw new Error("Configure the club identity settings before enabling sign-in.");
  }
  return betterAuth({
    appName: "Love & Good Works Club",
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: DATABASE_URL, max: 3 }),
    plugins: [
      emailOTP({
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp }) {
          const token = process.env.POSTMARK_SERVER_TOKEN;
          const sender = process.env.POSTMARK_FROM;
          if (!token || !sender) throw new Error("Postmark is not configured.");
          const result = await fetch("https://api.postmarkapp.com/email", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Postmark-Server-Token": token },
            body: JSON.stringify({
              From: sender,
              ReplyTo: process.env.POSTMARK_REPLY_TO?.trim() || undefined,
              To: email,
              Subject: "Your Love & Good Works Club sign-in code",
              TextBody: `Your club sign-in code is ${otp}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
              MessageStream: "outbound",
            }),
            signal: AbortSignal.timeout(12000),
          });
          if (!result.ok) throw new Error("Postmark could not deliver the sign-in code.");
        },
      }),
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof configureAuth> | undefined;
export function identity() {
  return (instance ??= configureAuth());
}

type Profile = {
  first_name: string;
  last_name: string;
  status: "pending" | "approved" | "declined";
  is_admin: boolean;
};

export const currentAccount = cache(async () => {
  const requestHeaders = await headers();
  if (!getSessionCookie(requestHeaders)) return null;
  const session = await identity().api.getSession({ headers: requestHeaders });
  if (!session?.user.emailVerified) return null;
  const [profile] = await sql<Profile[]>`
    select first_name, last_name, status, is_admin from members where user_id = ${session.user.id}
  `;
  return { id: session.user.id, email: session.user.email, profile };
});

export async function requireMember() {
  const account = await currentAccount();
  if (account?.profile?.status !== "approved") redirect("/account");
  return account;
}

export async function requireAdmin() {
  const account = await requireMember();
  if (!account.profile.is_admin) notFound();
  return account;
}
