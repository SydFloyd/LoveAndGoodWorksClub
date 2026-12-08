import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { requireAdmin, requireAdminWrite } from "@/lib/auth";
import { sql } from "@/lib/db";
import { PrayerListUpload } from "@/components/PrayerListUpload";
import { dateField } from "@/lib/prayer-lists";
import { isPrayerPdf, maxPrayerPdfBytes } from "@/lib/prayer-pdf";

async function publish(form: FormData) {
  "use server";
  await requireAdminWrite();
  const date = dateField.safeParse(form.get("date"));
  const file = form.get("pdf");
  if (!date.success || !(file instanceof File) || !file.size || file.size > maxPrayerPdfBytes)
    redirect("/admin/lists?error=file");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isPrayerPdf(bytes)) redirect("/admin/lists?error=file");
  const paragraphs = String(form.get("text") || "")
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean);
  const replace = form.get("replace") === "yes";
  const saved = await sql`
    insert into prayer_lists (published_on, original_pdf, paragraphs, file_hash)
    values (${date.data}, ${bytes}, ${sql.json(paragraphs)}, ${createHash("sha256").update(bytes).digest("hex")})
    on conflict (published_on) do update set original_pdf = excluded.original_pdf,
      paragraphs = excluded.paragraphs, file_hash = excluded.file_hash where ${replace}
    returning published_on
  `;
  if (!saved.length) redirect("/admin/lists?error=exists");
  redirect(`/prayer?list=${date.data}`);
}

export default async function PublishPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdmin();
  const { error } = await searchParams;
  return (
    <section className="card account-panel stack">
      <h1>Publish a prayer list</h1>
      <p>The most recent list date appears first on the prayer page.</p>
      {error && (
        <p role="alert">
          {error === "exists"
            ? "A list already exists for this date. To publish a correction, select Replace existing list."
            : "Choose a valid date and a PDF up to 3 MB."}
        </p>
      )}
      <form className="stack" action={publish}>
        <label>
          List date
          <input type="date" name="date" required />
        </label>
        <PrayerListUpload />
      </form>
    </section>
  );
}
