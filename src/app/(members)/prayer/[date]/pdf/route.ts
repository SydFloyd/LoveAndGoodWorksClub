import { currentAccount } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dateField } from "@/lib/prayer-lists";

export async function GET(request: Request, { params }: { params: Promise<{ date: string }> }) {
  const account = await currentAccount();
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (account?.profile?.status !== "approved")
    return new Response(null, { status: account ? 403 : 401, headers });
  const date = dateField.safeParse((await params).date);
  if (!date.success) return new Response(null, { status: 404, headers });
  const [row] = await sql<
    { original_pdf: Buffer }[]
  >`select original_pdf from prayer_lists where published_on = ${date.data}`;
  if (!row) return new Response(null, { status: 404, headers });
  const disposition = new URL(request.url).searchParams.has("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(row.original_pdf), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="LGWC-Prayers-${date.data}.pdf"`,
    },
  });
}
