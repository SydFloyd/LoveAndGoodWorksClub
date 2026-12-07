import { redirect } from "next/navigation";
import Link from "next/link";
import { currentAccount } from "@/lib/auth";
import { EmailForm, ProfileForm } from "@/components/AccountForms";

export default async function AccountPage() {
  const account = await currentAccount();
  if (account?.profile?.status === "approved") redirect("/prayer");
  return (
    <section className="card account-panel stack">
      {!account ? (
        <>
          <h1>Member access</h1>
          <p>
            Sign in or join the club with your email. An administrator reviews each new membership.
          </p>
          <EmailForm />
        </>
      ) : !account.profile ? (
        <>
          <h1>Join the club</h1>
          <p>
            We verified {account.email}. Tell us your name so an administrator can recognize your
            request.
          </p>
          <ProfileForm />
        </>
      ) : account.profile.status === "pending" ? (
        <>
          <h1>Membership requested</h1>
          <p>
            Thank you, {account.profile.first_name}. An administrator will review your request. Once
            approved, you can open the prayer lists and calendar.
          </p>
          <a className="button-primary" href="/account">
            Check approval status
          </a>
        </>
      ) : (
        <>
          <h1>Membership request declined</h1>
          <p>Contact a club administrator if your request needs another look.</p>
          <Link href="/">Return home</Link>
        </>
      )}
    </section>
  );
}
