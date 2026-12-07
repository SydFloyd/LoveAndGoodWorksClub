import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { issueDate } from "@/lib/prayer-lists";

export default async function HistoryPage() {
  await requireMember();
  const dates = await sql<
    { date: string }[]
  >`select published_on::text as date from prayer_lists order by published_on desc`;
  const years = [...new Set(dates.map((row) => row.date.slice(0, 4)))];
  return (
    <>
      <Link href="/prayer">← Latest prayer list</Link>
      <h1>Prayer list history</h1>
      {years.map((year) => (
        <section className="card stack" key={year}>
          <h2>{year}</h2>
          <ul className="archive-dates">
            {dates
              .filter((row) => row.date.startsWith(year))
              .map(({ date }) => (
                <li key={date}>
                  <Link href={`/prayer?list=${date}`}>{issueDate(date)}</Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {!dates.length && <p>Published lists will appear here.</p>}
    </>
  );
}
