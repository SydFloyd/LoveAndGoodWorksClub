import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";

export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const [key] = await sql`select id from passkey where "userId" = ${member.id} limit 1`;
  return (
    <>
      {!key && (
        <aside className="card setup-reminder">
          Set up a passkey for your next visit. <Link href="/account">Set up my sign-in</Link>
        </aside>
      )}
      {children}
    </>
  );
}
