import { betterAuth } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { passkey } from "@better-auth/passkey";
import { z } from "zod";
import { getSessionCookie, setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { redeemInvitation } from "@/lib/invitations";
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
      passkey({
        rpID: new URL(BETTER_AUTH_URL).hostname,
        rpName: "Love & Good Works Club",
        origin: new URL(BETTER_AUTH_URL).origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      }),
      {
        id: "membership-invitation",
        endpoints: {
          acceptClubInvitation: createAuthEndpoint(
            "/club-invitation/accept",
            {
              method: "POST",
              body: z.object({ token: z.string().max(64) }),
            },
            async (ctx) => {
              const result = await redeemInvitation(sql, ctx.body.token);
              if (result.status !== "accepted") return ctx.json({ status: result.status });
              const user = await ctx.context.internalAdapter.findUserById(result.userId);
              if (!user?.emailVerified) throw ctx.error("UNAUTHORIZED");
              const session = await ctx.context.internalAdapter.createSession(user.id);
              if (!session) throw ctx.error("INTERNAL_SERVER_ERROR");
              await setSessionCookie(ctx, { user, session });
              return ctx.json({ status: "accepted" as const });
            },
          ),
        },
      },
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
