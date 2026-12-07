import { MembershipForm } from "@/components/AccountForms";

export default function JoinPage() {
  return (
    <section className="card account-panel stack">
      <h1>Join the club</h1>
      <p>
        Tell us who you are. Once an administrator approves your request, we’ll email you a private
        link to choose your password.
      </p>
      <MembershipForm />
    </section>
  );
}
