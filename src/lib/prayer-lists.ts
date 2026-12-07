import { z } from "zod";
import { sql } from "@/lib/db";

export const dateField = z.iso.date();

export function issueDate(date: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(date + "T12:00:00Z"),
  );
}

export async function getPrayerList(date?: string) {
  const [list] = await sql<{ date: string; paragraphs: string[] }[]>`
    select published_on::text as date, paragraphs from prayer_lists
    ${date ? sql`where published_on = ${date}` : sql``}
    order by published_on desc limit 1`;
  return list;
}
