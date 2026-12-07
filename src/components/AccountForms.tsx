"use client";

import { useActionState } from "react";
import { completeProfile, enterAccount } from "@/app/account/actions";

export function EmailForm() {
  const [state, action, pending] = useActionState(enterAccount, {
    email: "",
    sent: false,
    message: "",
  });
  return (
    <form action={action} className="stack">
      {state.sent ? (
        <>
          <p>
            Enter the code sent to <strong>{state.email}</strong>.
          </p>
          <input type="hidden" name="email" value={state.email} />
          <label>
            Sign-in code
            <input
              key="code"
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
            />
          </label>
        </>
      ) : (
        <label>
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            defaultValue={state.email}
            required
            maxLength={254}
          />
        </label>
      )}
      <button
        className="button-primary"
        name="intent"
        value={state.sent ? "verify" : "send"}
        disabled={pending}
      >
        {pending ? "Please wait…" : state.sent ? "Verify code" : "Email me a code"}
      </button>
      {state.sent && (
        <div className="action-row">
          <button
            className="button-outline"
            name="intent"
            value="send"
            formNoValidate
            disabled={pending}
          >
            Send another code
          </button>
          <a href="/account">Change email</a>
        </div>
      )}
      <p aria-live="polite">{state.message}</p>
    </form>
  );
}

export function ProfileForm() {
  const [error, action, pending] = useActionState(completeProfile, "");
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
        Birthday (optional)
        <input
          name="birthday"
          type="date"
          autoComplete="bday"
          max={new Date().toISOString().slice(0, 10)}
        />
      </label>
      <button className="button-primary" disabled={pending}>
        Request membership
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
