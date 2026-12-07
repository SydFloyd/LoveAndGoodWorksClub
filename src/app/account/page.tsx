import Link from "next/link";
import { currentAccount } from "@/lib/auth";
import { sql } from "@/lib/db";
import { PasskeyButton, SetupLinkForm } from "@/components/AccountForms";

export default async function AccountPage() {
  const account = await currentAccount();
  const status = account?.profile?.status;
  if (account && status === "approved") {
    const [keys] = await sql<{ enrolled: boolean }[]>`
      select exists(select from passkey where "userId" = ${account.id}) as enrolled`;
    return (
      <section className="card account-panel stack">
        <h1>{keys.enrolled ? "Your account" : "Set up your sign-in"}</h1>
        <p>
          {keys.enrolled
            ? "You have a passkey for this site."
            : "Your membership is approved. Save a passkey to sign in with your usual device unlock, such as your fingerprint, face, or PIN."}
        </p>
        <PasskeyButton setup additional={keys.enrolled} />
        <details>
          <summary>Need a fresh setup link?</summary>
          <SetupLinkForm />
        </details>
        <Link href="/prayer">Continue to the prayer list</Link>
      </section>
    );
  }
  if (status)
    return (
      <section className="card account-panel stack">
        <h1>{status === "pending" ? "Membership requested" : "Membership request declined"}</h1>
        <p>
          {status === "pending"
            ? "An administrator will review your request. Look for an email when you’re approved."
            : "Contact a club administrator if your request needs another look."}
        </p>
      </section>
    );
  return (
    <section className="card account-panel stack">
      <h1>Member access</h1>
      <PasskeyButton />
      <p>
        Signing in for the first time or need a new passkey? Open the private link in your approval
        email.
      </p>
      <Link href="/account/join">Request membership</Link>
    </section>
  );
}
