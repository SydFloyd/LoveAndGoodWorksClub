import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { reviewMember } from "./members";
import { getPrayerRequestStats } from "@/lib/data";

const messages: Record<string, string> = {
  sent: "Approval email sent.",
  already: "This member was already approved.",
  recent: "A link was requested in the last minute. Check its delivery status below.",
  "member-limit": "This member has reached today’s email limit. Try again tomorrow.",
  "club-limit": "The club’s email allowance has been reached. Approved memberships are saved.",
  failed:
    "Membership is approved. Email delivery could not be confirmed. You can retry in one minute.",
  declined: "Member access updated.",
  unavailable: "The invitation is unavailable. Refresh the member list.",
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ membership?: string }>;
}) {
  const notice = messages[(await searchParams).membership ?? ""];
  await requireAdmin();
  const [members, stats] = await Promise.all([
    sql<
      {
        user_id: string;
        first_name: string;
        last_name: string;
        email: string;
        status: string;
        is_admin: boolean;
        enrolled: boolean;
        delivery: string | null;
      }[]
    >`
      select m.user_id, m.first_name, m.last_name, u.email, m.status, m.is_admin,
        (exists(select from passkey p where p."userId" = m.user_id) or
         exists(select from account a where a."userId" = m.user_id and a."providerId" = 'credential' and a.password is not null)) as enrolled,
        (select i.delivery from membership_invitations i where i.user_id = m.user_id and i.revoked_at is null order by i.issued_at desc limit 1) as delivery
      from members m join "user" u on u.id = m.user_id
      order by (m.status = 'pending') desc, m.requested_at desc`,
    getPrayerRequestStats(),
  ]);
  return (
    <>
      <h1>Club administration</h1>
      <section className="card stack">
        <h2>Membership</h2>
        {notice && <p role="status">{notice}</p>}
        {members.map((m) => (
          <article className="member-row" key={m.user_id}>
            <div>
              <strong>
                {m.first_name} {m.last_name}
              </strong>
              <br />
              {m.email}
              <br />
              <small>
                {m.is_admin ? "Administrator" : m.status}
                {m.status === "approved" &&
                  (m.enrolled
                    ? " · Sign-in set up"
                    : m.delivery === "sent"
                      ? " · Invitation sent"
                      : m.delivery
                        ? " · Delivery unconfirmed"
                        : " · Needs setup invitation")}
              </small>
            </div>
            {!m.is_admin && (
              <form action={reviewMember} className="action-row">
                <input type="hidden" name="id" value={m.user_id} />
                {m.status !== "approved" && (
                  <button className="button-primary" name="decision" value="approved">
                    Approve
                  </button>
                )}
                {m.status === "approved" && (
                  <button className="button-outline" name="decision" value="send">
                    Send setup invitation
                  </button>
                )}
                {m.status !== "declined" && (
                  <button className="button-outline" name="decision" value="declined">
                    {m.status === "approved" ? "Revoke access" : "Decline"}
                  </button>
                )}
              </form>
            )}
          </article>
        ))}
      </section>
      <div className="action-row">
        <Link className="button-primary" href="/admin/lists">
          Publish a prayer list
        </Link>
        <Link className="button-outline" href="/admin/prayer">
          Review requests ({stats.unreviewed})
        </Link>
        <Link className="button-outline" href="/admin/content">
          Manage resources
        </Link>
      </div>
    </>
  );
}
