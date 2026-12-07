"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useInvitation } from "@/app/account/actions";

function subscribeToLink(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export function InvitationForm() {
  // Fragments keep private links out of request URLs, referrers and access logs.
  const token = useSyncExternalStore(
    subscribeToLink,
    () => window.location.hash.slice(1),
    () => "",
  );
  return <InvitationActions key={token} token={token} />;
}

function InvitationActions({ token }: { token: string }) {
  const [state, action, pending] = useActionState(useInvitation, { canRenew: false, message: "" });
  return (
    <form className="stack" action={action}>
      <input type="hidden" name="token" value={token} />
      {state.message && <p role="status">{state.message}</p>}
      <button
        className="button-primary"
        name="intent"
        value={state.canRenew ? "renew" : "accept"}
        disabled={pending || !token}
      >
        {pending
          ? "Please wait…"
          : state.canRenew
            ? "Email me a fresh link"
            : "Continue to my account"}
      </button>
      {!token && <p>Open the complete private link from your approval email to continue.</p>}
    </form>
  );
}
