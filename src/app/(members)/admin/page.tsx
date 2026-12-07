import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { reviewMember } from "./members";
import { getPrayerRequestStats } from "@/lib/data";

export default async function AdminPage() {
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
      }[]
    >`
      select m.user_id, m.first_name, m.last_name, u.email, m.status, m.is_admin
      from members m join "user" u on u.id = m.user_id
      order by (m.status = 'pending') desc, m.requested_at desc`,
    getPrayerRequestStats(),
  ]);
  return (
    <>
      <h1>Club administration</h1>
      <section className="card stack">
        <h2>Membership</h2>
        {members.map((m) => (
          <article className="member-row" key={m.user_id}>
            <div>
              <strong>
                {m.first_name} {m.last_name}
              </strong>
              <br />
              {m.email}
              <br />
              <small>{m.is_admin ? "Administrator" : m.status}</small>
            </div>
            {!m.is_admin && (
              <form action={reviewMember} className="action-row">
                <input type="hidden" name="id" value={m.user_id} />
                {m.status !== "approved" && (
                  <button className="button-primary" name="decision" value="approved">
                    Approve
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
