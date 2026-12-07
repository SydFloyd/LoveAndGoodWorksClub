import Link from "next/link";
import { currentAccount, getSignInMethods } from "@/lib/auth";
import { PasskeyButton, SetupLinkForm } from "@/components/AccountForms";
import { FirstPasswordForm, PasswordSignIn } from "@/components/PasswordForms";

export default async function AccountPage() {
  const account = await currentAccount();
  const status = account?.profile?.status;
  if (account && status === "approved") {
    const { has_password, has_passkey } = await getSignInMethods(account.id);
    return (
      <section className="card account-panel stack">
        <h1>{has_password ? "Your account" : "Choose your password"}</h1>
        {has_password ? (
          <p>You can sign in with {account.email} and your password.</p>
        ) : (
          <>
            <p>Save a password to use the next time you sign in.</p>
            <FirstPasswordForm email={account.email} />
          </>
        )}
        <details open={has_passkey || undefined}>
          <summary>Passkeys (optional)</summary>
          <p>
            {has_passkey
              ? "You already have a passkey for this site."
              : "You can also use your device’s fingerprint, face recognition, or PIN to sign in."}
          </p>
          <PasskeyButton setup additional={has_passkey} />
        </details>
        <details>
          <summary>Need a private setup link?</summary>
          <p>Use this link to reset your password or recover your account.</p>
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
      <h1>Member sign-in</h1>
      <PasswordSignIn />
      <details>
        <summary>Forgot your password?</summary>
        <p>
          Open the private link in your club approval email to choose a new password. An expired or
          used link lets you request a fresh one. If you’ve lost the email, a club administrator can
          send you a setup link.
        </p>
      </details>
      <PasskeyButton />
      <p>First time here? Open your approval email to choose your password.</p>
      <Link href="/account/join">Request membership</Link>
    </section>
  );
}
