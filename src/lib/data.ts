import { unstable_noStore as noStore } from "next/cache";
import { sql } from "@/lib/db";
import type { PrayerRequest, ResourceLink } from "@/lib/types";

type PrayerRequestRow = {
  id: number | string;
  requester_name: string | null;
  requester_email: string | null;
  is_anonymous: boolean;
  request_text: string;
  reviewed: boolean;
  reviewer_note: string;
  submitted_ip_hash: string;
  created_at: Date;
};

type ResourceRow = {
  id: number | string;
  category: "BOOK" | "ARTICLE" | "TOOL";
  title: string;
  url: string;
  description: string;
  created_at: Date;
};

function mapPrayerRequest(row: PrayerRequestRow): PrayerRequest {
  const id = Number(row.id);
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error(`Invalid prayer request id: ${String(row.id)}`);
  }

  return {
    id,
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    isAnonymous: row.is_anonymous,
    requestText: row.request_text,
    reviewed: row.reviewed,
    reviewerNote: row.reviewer_note,
    submittedIpHash: row.submitted_ip_hash,
    createdAt: row.created_at,
  };
}

function mapResource(row: ResourceRow): ResourceLink {
  const id = Number(row.id);
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error(`Invalid resource id: ${String(row.id)}`);
  }

  return {
    id,
    category: row.category,
    title: row.title,
    url: row.url,
    description: row.description,
    createdAt: row.created_at,
  };
}

export async function createPrayerRequest(input: {
  requesterName: string | null;
  requesterEmail: string | null;
  isAnonymous: boolean;
  requestText: string;
  submittedIpHash: string;
}) {
  await sql`
    insert into prayer_requests (
      requester_name,
      requester_email,
      is_anonymous,
      request_text,
      submitted_ip_hash
    )
    values (
      ${input.requesterName},
      ${input.requesterEmail},
      ${input.isAnonymous},
      ${input.requestText},
      ${input.submittedIpHash}
    )
  `;
}

export async function listPrayerRequestsSince(days: number) {
  noStore();
  const rows = await sql<PrayerRequestRow[]>`
    select
      id,
      requester_name,
      requester_email,
      is_anonymous,
      request_text,
      reviewed,
      reviewer_note,
      submitted_ip_hash,
      created_at
    from prayer_requests
    where created_at >= now() - (${days} * interval '1 day')
    order by created_at desc
  `;
  return rows.map(mapPrayerRequest);
}

function normalizeDateFilter(value?: string) {
  const input = value?.trim() || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return null;
  }
  const parsed = new Date(`${input}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : input;
}

export async function listPrayerRequests(params: {
  page: number;
  pageSize: number;
  pendingOnly?: boolean;
  requesterName?: string;
  fromDate?: string;
  toDate?: string;
}) {
  noStore();
  const pendingOnly = Boolean(params.pendingOnly);
  const requesterName = params.requesterName?.trim() || null;
  const fromDate = normalizeDateFilter(params.fromDate);
  const toDate = normalizeDateFilter(params.toDate);
  const pageSize = Number.isFinite(params.pageSize) ? Math.max(1, Math.min(100, Math.floor(params.pageSize))) : 25;
  const requestedPage = Number.isFinite(params.page) ? Math.max(1, Math.floor(params.page)) : 1;

  const [countRow] = await sql<{ total: number | string }[]>`
    select count(*)::int as total
    from prayer_requests p
    where (
      ${pendingOnly}::boolean = false
      or p.reviewed = false
    )
    and (
      ${requesterName}::text is null
      or coalesce(p.requester_name, '') ilike '%' || ${requesterName} || '%'
    )
    and (
      ${fromDate}::date is null
      or p.created_at::date >= ${fromDate}::date
    )
    and (
      ${toDate}::date is null
      or p.created_at::date <= ${toDate}::date
    )
  `;

  const total = Number(countRow?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  const rows = await sql<PrayerRequestRow[]>`
    select
      p.id,
      p.requester_name,
      p.requester_email,
      p.is_anonymous,
      p.request_text,
      p.reviewed,
      p.reviewer_note,
      p.submitted_ip_hash,
      p.created_at
    from prayer_requests p
    where (
      ${pendingOnly}::boolean = false
      or p.reviewed = false
    )
    and (
      ${requesterName}::text is null
      or coalesce(p.requester_name, '') ilike '%' || ${requesterName} || '%'
    )
    and (
      ${fromDate}::date is null
      or p.created_at::date >= ${fromDate}::date
    )
    and (
      ${toDate}::date is null
      or p.created_at::date <= ${toDate}::date
    )
    order by p.created_at desc
    limit ${pageSize}
    offset ${offset}
  `;

  return {
    items: rows.map(mapPrayerRequest),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getPrayerRequestStats() {
  noStore();
  const [row] = await sql<{ total: number | string; unreviewed: number | string }[]>`
    select
      count(*)::int as total,
      count(*) filter (where reviewed = false)::int as unreviewed
    from prayer_requests
  `;

  return {
    total: Number(row?.total || 0),
    unreviewed: Number(row?.unreviewed || 0),
  };
}

export async function markPrayerReviewed(id: number, reviewerNote: string) {
  await sql`
    update prayer_requests
    set reviewed = true, reviewer_note = ${reviewerNote}
    where id = ${id}
  `;
}

export async function getResources() {
  const rows = await sql<ResourceRow[]>`
    select id, category, title, url, description, created_at
    from resources_links
    order by category asc, created_at asc
  `;
  return rows.map(mapResource);
}

export async function createResource(input: {
  category: "BOOK" | "ARTICLE" | "TOOL";
  title: string;
  url: string;
  description: string;
}) {
  await sql`
    insert into resources_links (category, title, url, description)
    values (${input.category}, ${input.title}, ${input.url}, ${input.description})
  `;
}

export async function updateResource(input: {
  id: number;
  category: "BOOK" | "ARTICLE" | "TOOL";
  title: string;
  url: string;
  description: string;
}) {
  await sql`
    update resources_links
    set
      category = ${input.category},
      title = ${input.title},
      url = ${input.url},
      description = ${input.description}
    where id = ${input.id}
  `;
}

export async function deleteResource(id: number) {
  await sql`
    delete from resources_links
    where id = ${id}
  `;
}
