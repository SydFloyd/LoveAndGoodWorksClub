"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function reviewMember(form: FormData) {
  await requireAdmin();
  const id = form.get("id");
  const decision = form.get("decision");
  if (typeof id !== "string" || (decision !== "approved" && decision !== "declined")) return;
  await sql`update members set status = ${decision} where user_id = ${id} and not is_admin`;
  revalidatePath("/admin");
}
