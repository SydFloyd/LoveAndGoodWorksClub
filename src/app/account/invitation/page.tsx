import { InvitationForm } from "@/components/InvitationForm";

export const metadata = { title: "Membership invitation", robots: { index: false, follow: false } };

export default function InvitationPage() {
  return (
    <section className="card account-panel stack">
      <h1>Your membership invitation</h1>
      <p>
        Continue to open your account. If your link has expired, you can request a fresh one here.
      </p>
      <InvitationForm />
    </section>
  );
}
