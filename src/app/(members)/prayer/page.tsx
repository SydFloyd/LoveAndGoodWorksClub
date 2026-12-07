import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dateField, getPrayerList, issueDate } from "@/lib/prayer-lists";

async function sharePrayer(form: FormData) {
  "use server";
  const account = await requireMember();
  const date = dateField.safeParse(form.get("date"));
  if (!date.success) notFound();
  const body = String(form.get("prayer") ?? "").trim();
  if (!body || body.length > 3000)
    redirect(`/prayer?list=${date.data}&error=prayer#member-prayers`);
  const rows = await sql`
    insert into list_prayers (published_on, author_id, body)
    select published_on, ${account.id}, ${body} from prayer_lists where published_on = ${date.data}
    returning id`;
  if (!rows.length) notFound();
  redirect(`/prayer?list=${date.data}&posted=1#member-prayers`);
}

export default async function PrayerPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string; error?: string; posted?: string; password?: string }>;
}) {
  const account = await requireMember();
  const params = await searchParams;
  if (params.list !== undefined && !dateField.safeParse(params.list).success) notFound();
  const list = await getPrayerList(params.list);
  if (params.list && !list) notFound();
  const pdf = list && `/prayer/${list.date}/pdf`;
  const prayers = list
    ? await sql<{ id: string; first_name: string; last_name: string; body: string }[]>`
    select p.id, m.first_name, m.last_name, p.body from list_prayers p join members m on m.user_id = p.author_id
    where p.published_on = ${list.date} order by p.posted_at, p.id`
    : [];
  return (
    <>
      {params.password === "saved" && <p className="card" role="status">Your password is saved. Use your email and password next time you sign in.</p>}
      <div className="section-heading">
        <h1>Prayer</h1>
        <div className="action-row">
          <Link className="button-primary" href="/prayer/request">
            Submit prayer request
          </Link>
          <Link className="button-outline" href="/prayer/history">
            View history
          </Link>
          {account.profile.is_admin && (
            <Link className="button-outline" href="/admin/lists">
              Publish a prayer list
            </Link>
          )}
        </div>
      </div>
      {!list ? (
        <section className="card stack">
          <h2>Weekly prayer list</h2>
          <p>The first list will appear here when it’s published.</p>
        </section>
      ) : (
        <>
          <article className="card list-sheet">
            <header>
              <p className="eyebrow">{params.list ? "Prayer list" : "Latest prayer list"}</p>
              <h2>{issueDate(list.date)}</h2>
              <div className="action-row">
                <a className="button-outline" href={pdf + "?download"} download>
                  Download PDF
                </a>
                <Link className="button-outline" href={`/prayer/${list.date}/print`}>
                  Print PDF
                </Link>
              </div>
            </header>
            {list.paragraphs.length > 0 ? (
              <div className="list-text">
                {list.paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            ) : (
              <>
                <object
                  className="embedded-list"
                  data={pdf}
                  type="application/pdf"
                  aria-label="Prayer list PDF"
                >
                  <a href={pdf}>Read the original PDF</a>
                </object>
                <a href={pdf} target="_blank" rel="noreferrer">
                  Open PDF in a new tab
                </a>
              </>
            )}
          </article>
          <section className="card stack list-sheet" id="member-prayers">
            <h2>Member prayers</h2>
            <p>Prayers shared here are visible to club members reading this list.</p>
            {prayers.map((p) => (
              <article className="posted-prayer" key={p.id}>
                <strong>
                  {p.first_name} {p.last_name}
                </strong>
                <p>{p.body}</p>
              </article>
            ))}
            {params.error && <p role="alert">Enter a prayer of up to 3,000 characters.</p>}
            {params.posted && <p role="status">Your prayer was added.</p>}
            <form className="stack" action={sharePrayer}>
              <input type="hidden" name="date" value={list.date} />
              <label>
                Add your prayer
                <textarea name="prayer" rows={3} required maxLength={3000} />
              </label>
              <button className="button-primary">Share prayer</button>
            </form>
          </section>
        </>
      )}
    </>
  );
}
