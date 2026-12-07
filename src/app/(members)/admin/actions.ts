"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  deleteResource,
  createResource,
  markPrayerReviewed,
  updateResource,
} from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { adminResourceSchema } from "@/lib/validation";

function stringValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function resolvePrayerReturnPath(returnTo: string) {
  const fallback = "/admin/prayer";
  const trimmed = returnTo.trim();
  if (!trimmed.startsWith("/admin/prayer")) {
    return fallback;
  }
  return trimmed;
}

function appendQueryParam(path: string, key: string, value: string) {
  const [pathname, queryString = ""] = path.split("?", 2);
  const query = new URLSearchParams(queryString);
  query.set(key, value);
  const nextQuery = query.toString();
  return nextQuery ? `${pathname}?${nextQuery}` : pathname;
}

export async function createResourceAction(formData: FormData) {
  await requireAdmin();
  const parsed = adminResourceSchema.safeParse({
    category: stringValue(formData, "category"),
    title: stringValue(formData, "title"),
    url: stringValue(formData, "url"),
    description: stringValue(formData, "description"),
  });

  if (!parsed.success) {
    redirect("/admin/content?error=invalid-resource");
  }

  await createResource({
    category: parsed.data.category,
    title: parsed.data.title,
    url: parsed.data.url,
    description: parsed.data.description || "",
  });

  revalidatePath("/resources");
  revalidatePath("/admin/content");
  redirect("/admin/content?updated=resource");
}

export async function updateResourceAction(formData: FormData) {
  await requireAdmin();
  const parsed = adminResourceSchema.safeParse({
    category: stringValue(formData, "category"),
    title: stringValue(formData, "title"),
    url: stringValue(formData, "url"),
    description: stringValue(formData, "description"),
  });
  const id = Number(stringValue(formData, "id"));

  if (!parsed.success || !Number.isFinite(id) || id <= 0) {
    redirect("/admin/content?error=invalid-resource-update");
  }

  await updateResource({
    id,
    category: parsed.data.category,
    title: parsed.data.title,
    url: parsed.data.url,
    description: parsed.data.description || "",
  });

  revalidatePath("/resources");
  revalidatePath("/admin/content");
  redirect("/admin/content?updated=resource-update");
}

export async function deleteResourceAction(formData: FormData) {
  await requireAdmin();
  const id = Number(stringValue(formData, "id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirect("/admin/content?error=invalid-resource-delete");
  }

  await deleteResource(id);

  revalidatePath("/resources");
  revalidatePath("/admin/content");
  redirect("/admin/content?updated=resource-delete");
}

export async function markPrayerReviewedAction(formData: FormData) {
  await requireAdmin();
  const idRaw = stringValue(formData, "id");
  const note = stringValue(formData, "reviewerNote");
  const returnTo = resolvePrayerReturnPath(stringValue(formData, "returnTo"));
  const id = Number(idRaw);

  if (!Number.isFinite(id)) {
    redirect(appendQueryParam(returnTo, "error", "invalid-id"));
  }

  await markPrayerReviewed(id, note.trim());
  revalidatePath("/admin/prayer");
  redirect(appendQueryParam(returnTo, "updated", "1"));
}
