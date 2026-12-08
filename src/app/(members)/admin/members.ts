"use server";

import { inTransaction } from "@/lib/transaction";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminWrite } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendInvitation } from "@/lib/invitations";

export async function reviewMember(form: FormData) {
  await requireAdminWrite();
  const id = form.get("id");
  const decision = form.get("decision");
  if (typeof id !== "string") return;
  let notice: string;
  if (decision === "declined") {
    await inTransaction(sql, async (tx) => {
      const rows =
        await tx`update members set status = 'declined' where user_id = ${id} and not is_admin returning user_id`;
      if (!rows.length) return;
      await tx`update membership_invitations set revoked_at = now() where user_id = ${id} and revoked_at is null`;
      await tx`delete from session where "userId" = ${id}`;
      await tx`delete from account where "userId" = ${id} and "providerId" = 'credential'`;
      await tx`delete from passkey where "userId" = ${id}`;
    });
    notice = "declined";
  } else if (decision === "approved" || decision === "send") {
    notice = await sendInvitation(sql, {
      kind: decision === "approved" ? "approve" : "send",
      memberId: id,
    });
  } else return;
  revalidatePath("/admin");
  redirect("/admin?membership=" + notice);
}
