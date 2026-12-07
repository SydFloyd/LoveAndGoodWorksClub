import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { TransactionTag } from "./transaction.ts";
import { validNewPassword } from "./password-policy.ts";

// Both callers lock the approved membership before writing. Only a newly redeemed
// mailbox invitation may replace an existing password without knowing the old one.
export async function saveMemberPassword(
  tx: TransactionTag,
  userId: string,
  password: string,
  mode: "initial" | "invitation",
) {
  if (!validNewPassword(password)) throw new Error("Invalid new password length.");
  const [credential] = await tx<{ id: string; configured: boolean }[]>`
    select id, password is not null as configured from account
    where "providerId" = 'credential' and "accountId" = ${userId} and "userId" = ${userId}`;
  if (mode === "initial" && credential?.configured) return false;
  const hash = await hashPassword(password);
  if (credential) {
    await tx`update account set password = ${hash}, "updatedAt" = now() where id = ${credential.id}`;
  } else {
    await tx`insert into account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
      values (${randomUUID()}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())`;
  }
  if (mode === "invitation") await tx`delete from session where "userId" = ${userId}`;
  return true;
}
