"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  deleteResource,
  createResource,
  markPrayerReviewed,
  updateResource,
} from "@/lib/data";
import { requireAdminWrite } from "@/lib/auth";
import { adminResourceSchema, prayerReviewRedirect } from "@/lib/validation";

function stringValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createResourceAction(formData: FormData) {
  await requireAdminWrite();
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
  await requireAdminWrite();
  const parsed = adminResourceSchema.safeParse({
    category: stringValue(formData, "category"),
    title: stringValue(formData, "title"),
    url: stringValue(formData, "url"),
    description: stringValue(formData, "description"),
  });
  const id = Number(stringValue(formData, "id"));

  if (!parsed.success || !Number.isSafeInteger(id) || id <= 0) {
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
  await requireAdminWrite();
  const id = Number(stringValue(formData, "id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/admin/content?error=invalid-resource-delete");
  }

  await deleteResource(id);

  revalidatePath("/resources");
  revalidatePath("/admin/content");
  redirect("/admin/content?updated=resource-delete");
}

export async function markPrayerReviewedAction(formData: FormData) {
  await requireAdminWrite();
  const idRaw = stringValue(formData, "id");
  const note = stringValue(formData, "reviewerNote").trim();
  const returnTo = stringValue(formData, "returnTo");
  const id = Number(idRaw);

  if (!Number.isSafeInteger(id) || id <= 0 || note.length > 500 || note.includes("\0")) {
    redirect(prayerReviewRedirect(returnTo, "error", "invalid-review"));
  }

  await markPrayerReviewed(id, note);
  revalidatePath("/admin/prayer");
  redirect(prayerReviewRedirect(returnTo, "updated", "1"));
}
