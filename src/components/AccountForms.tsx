"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";
import { requestMembership, sendMySetupLink } from "@/app/account/actions";

const client = createAuthClient({ plugins: [passkeyClient()] });

export function PasskeyButton({
  setup = false,
  additional = false,
}: {
  setup?: boolean;
  additional?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function proceed() {
    if (!window.PublicKeyCredential) {
      setError(
        "This browser can’t use passkeys. Open the club site in a recent browser on your phone or computer.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = setup ? await client.passkey.addPasskey() : await client.signIn.passkey();
      if (result.error) throw new Error();
      router.refresh();
      router.push("/prayer");
    } catch {
      setBusy(false);
      setError(
        setup
          ? "Passkey setup didn’t finish. Try again, or email yourself a fresh setup link below."
          : "Sign-in didn’t finish. Try again with your passkey, or open your approval email to recover access.",
      );
    }
  }
  return (
    <div className="stack">
      <button type="button" className="button-outline" onClick={proceed} disabled={busy}>
        {busy
          ? "Waiting for your device…"
          : setup
            ? additional
              ? "Add another passkey"
              : "Set up my passkey"
            : "Sign in with a passkey"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function SetupLinkForm() {
  const [message, action, pending] = useActionState(sendMySetupLink, "");
  return (
    <form action={action} className="stack">
      <button className="button-outline" disabled={pending}>
        Email me a setup link
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export function MembershipForm() {
  const [state, action, pending] = useActionState(requestMembership, { done: false, message: "" });
  if (state.done)
    return (
      <div className="stack" role="status">
        <h2>Request received</h2>
        <p>{state.message}</p>
        <Link href="/">Return home</Link>
      </div>
    );
  return (
    <form action={action} className="stack">
      <label>
        First name
        <input name="first" autoComplete="given-name" required maxLength={80} />
      </label>
      <label>
        Last name
        <input name="last" autoComplete="family-name" required maxLength={80} />
      </label>
      <label>
        Email address
        <input type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        Birthday (optional)
        <input
          name="birthday"
          type="date"
          autoComplete="bday"
          max={new Date().toISOString().slice(0, 10)}
        />
      </label>
      <button className="button-primary" disabled={pending}>
        {pending ? "Submitting…" : "Request membership"}
      </button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
