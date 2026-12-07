import Link from "next/link";
import { getSignInMethods, requireMember } from "@/lib/auth";

export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const methods = await getSignInMethods(member.id);
  return (
    <>
      {!methods.has_password && !methods.has_passkey && (
        <aside className="card setup-reminder">
          Choose a password for your next visit. <Link href="/account">Set up my password</Link>
        </aside>
      )}
      {children}
    </>
  );
}
