import nextEnv from "@next/env";
import postgres from "postgres";
import { sendInvitation } from "../src/lib/invitations.ts";

nextEnv.loadEnvConfig(process.cwd());
const email = process.env.CLUB_ADMIN_EMAIL?.trim().toLowerCase();
if (!email || !process.env.DATABASE_URL)
  throw new Error("Configure CLUB_ADMIN_EMAIL and DATABASE_URL first.");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  const [admin] = await sql`update members m set is_admin = true, status = 'approved' from "user" u
    where u.id = m.user_id and u.email = ${email} returning m.user_id`;
  if (!admin)
    throw new Error("Submit the membership form with the configured administrator address first.");
  const result = await sendInvitation(sql, { kind: "send", memberId: admin.user_id });
  console.log("Administrator setup invitation:", result);
  if (result !== "sent" && result !== "recent") process.exitCode = 1;
} finally {
  await sql.end();
}
