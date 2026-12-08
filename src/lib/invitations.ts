import { saveMemberPassword } from "./member-password.ts";
import { inTransaction } from "./transaction.ts";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type postgres from "postgres";

type Database = postgres.Sql;
type InvitationRequest =
  { kind: "approve" | "send"; memberId: string } | { kind: "renew"; token: string };
export type Delivery =
  "sent" | "unavailable" | "recent" | "member-limit" | "club-limit" | "failed" | "already";

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

const missingDigest = Buffer.alloc(32);

function matchesDigest(expected: string, stored?: string) {
  const candidate = stored && /^[a-f0-9]{64}$/.test(stored) ? Buffer.from(stored, "hex") : null;
  const matches = timingSafeEqual(Buffer.from(expected, "hex"), candidate ?? missingDigest);
  return candidate !== null && matches;
}

export function validInvitation(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export async function sendInvitation(sql: Database, request: InvitationRequest): Promise<Delivery> {
  if (request.kind === "renew" && !validInvitation(request.token)) return "unavailable";
  const token = randomBytes(32).toString("base64url");
  const digest = tokenDigest(token);
  const reservation = await inTransaction(sql, async (tx) => {
    // Serialize reservations, including across serverless instances, before spending mail quota.
    await tx`select pg_advisory_xact_lock(984502746)`;
    let memberId: string;
    if (request.kind === "renew") {
      const renewalDigest = tokenDigest(request.token);
      const [ticket] = await tx<{ user_id: string; digest: string }[]>`
        select user_id, digest from membership_invitations
        where digest = ${renewalDigest} and revoked_at is null`;
      if (!matchesDigest(renewalDigest, ticket?.digest) || !ticket)
        return { result: "unavailable" } as const;
      memberId = ticket.user_id;
    } else {
      memberId = request.memberId;
    }
    const [member] = await tx<
      { user_id: string; status: string; email: string; is_admin: boolean }[]
    >`
      select m.user_id, m.status, m.is_admin, u.email from members m join "user" u on m.user_id = u.id
      where m.user_id = ${memberId}
      for update of m`;
    if (!member) return { result: "unavailable" } as const;
    if (request.kind === "approve") {
      if (member.status === "approved") return { result: "already" } as const;
      if (member.is_admin) return { result: "unavailable" } as const;
      await tx`update members set status = 'approved' where user_id = ${member.user_id}`;
    } else if (member.status !== "approved") {
      return { result: "unavailable" } as const;
    }
    const [usage] = await tx<{ recent: boolean; daily: number; monthly: number }[]>`
      select count(*) filter (where user_id = ${member.user_id} and issued_at > now() - interval '1 minute') > 0 as recent,
        count(*) filter (where user_id = ${member.user_id} and issued_at > now() - interval '1 day')::int as daily,
        count(*)::int as monthly
      from membership_invitations where issued_at > now() - interval '31 days'`;
    if (usage.recent) return { result: "recent" } as const;
    if (usage.daily >= 3) return { result: "member-limit" } as const;
    if (usage.monthly >= 80) return { result: "club-limit" } as const;
    await tx`insert into membership_invitations (digest, user_id) values (${digest}, ${member.user_id})`;
    return { email: member.email } as const;
  });
  if (reservation.result) return reservation.result;
  let delivered = false;
  try {
    const { POSTMARK_SERVER_TOKEN, POSTMARK_FROM, POSTMARK_REPLY_TO, BETTER_AUTH_URL } =
      process.env;
    if (!POSTMARK_SERVER_TOKEN || !POSTMARK_FROM || !BETTER_AUTH_URL)
      throw new Error("Missing email settings");
    const url = new URL("/account/invitation", BETTER_AUTH_URL);
    url.hash = token;
    const response = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": POSTMARK_SERVER_TOKEN,
      },
      body: JSON.stringify({
        From: POSTMARK_FROM,
        To: reservation.email,
        ReplyTo: POSTMARK_REPLY_TO || undefined,
        Subject: "Your Love & Good Works Club membership is approved",
        TextBody: `Your membership is approved. Open your private link to choose a password and sign in:\n\n${url.href}\n\nThis sign-in link works once within 30 days. Keep this email. If the link has expired or you forget your password, open it again to request a fresh link. Your membership stays approved. Please keep this link private.`,
        MessageStream: "outbound",
        TrackLinks: "None",
        TrackOpens: false,
      }),
      signal: AbortSignal.timeout(12000),
    });
    delivered = response.ok && (await response.json()).ErrorCode === 0;
  } catch {
    // A timeout can occur after provider acceptance. Retain the link and count the attempt.
  }
  await sql`update membership_invitations set delivery = ${delivered ? "sent" : "unconfirmed"} where digest = ${digest}`;
  return delivered ? "sent" : "failed";
}

export async function inspectInvitation(sql: Database, token: string) {
  if (!validInvitation(token)) return;
  const digest = tokenDigest(token);
  const [ticket] = await sql<{ digest: string; active: boolean; email: string; has_password: boolean }[]>`
    select i.digest, i.used_at is null and i.issued_at + interval '30 days' > now() as active, u.email,
      exists(select from account a where a."userId" = m.user_id and a."providerId" = 'credential' and a.password is not null) as has_password
    from membership_invitations i join members m on i.user_id = m.user_id join "user" u on u.id = m.user_id
    where i.digest = ${digest} and i.revoked_at is null and m.status = 'approved'`;
  if (!matchesDigest(digest, ticket?.digest) || !ticket) return;
  return { active: ticket.active, email: ticket.email, has_password: ticket.has_password };
}

export async function redeemInvitation(sql: Database, token: string, newPassword?: string) {
  if (!validInvitation(token)) return { status: "unavailable" } as const;
  const digest = tokenDigest(token);
  return inTransaction(sql, async (tx) => {
    const [member] = await tx<{ user_id: string; digest: string }[]>`
      select m.user_id, i.digest from members m join membership_invitations i on i.user_id = m.user_id
      where i.digest = ${digest} and m.status = 'approved' for update of m`;
    if (!matchesDigest(digest, member?.digest) || !member) return { status: "unavailable" } as const;
    const [ticket] = await tx<{ active: boolean }[]>`
      select used_at is null and issued_at + interval '30 days' > now() as active
      from membership_invitations where digest = ${digest} and revoked_at is null`;
    if (!ticket) return { status: "unavailable" } as const;
    if (!ticket.active) return { status: "renew" } as const;
    if (newPassword !== undefined)
      await saveMemberPassword(tx, member.user_id, newPassword, "invitation");
    await tx`update membership_invitations set used_at = now() where user_id = ${member.user_id} and used_at is null and revoked_at is null`;
    await tx`update "user" set "emailVerified" = true, "updatedAt" = now() where id = ${member.user_id}`;
    return { status: "accepted", userId: member.user_id } as const;
  });
}
