"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useInvitation } from "@/app/account/actions";
import { PasswordField } from "@/components/PasswordForms";

function subscribeToLink(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export function InvitationForm() {
  const token = useSyncExternalStore(
    subscribeToLink,
    () => window.location.hash.slice(1),
    () => "",
  );
  return <InvitationActions key={token} token={token} />;
}

function InvitationActions({ token }: { token: string }) {
  const [state, action, pending] = useActionState(useInvitation, { step: "open", message: "" });
  const setup = state.step === "password";
  const renew = state.step === "renew";
  return (
    <form action={action} className="stack">
      <input type="hidden" name="token" value={token} />
      {setup && (
        <>
          <h2>{state.hasPassword ? "Reset your password" : "Choose your password"}</h2>
          <label>
            Email address
            <input type="email" name="email" autoComplete="username" value={state.email} readOnly />
          </label>
          <PasswordField create label="New password" />
        </>
      )}
      {state.message && <p role="status">{state.message}</p>}
      <button
        className="button-primary"
        name="intent"
        value={setup ? "save" : renew ? "renew" : "open"}
        disabled={pending || !token}
      >
        {pending
          ? "Please wait…"
          : setup
            ? "Save password and sign in"
            : renew
              ? "Email me a fresh link"
              : "Continue to my account"}
      </button>
      {setup && (
        <button
          className="button-outline"
          name="intent"
          value="skip"
          formNoValidate
          disabled={pending}
        >
          {state.hasPassword ? "Continue without changing my password" : "Other sign-in options"}
        </button>
      )}
      {!token && <p>Open the complete private link from your approval email to continue.</p>}
    </form>
  );
}
