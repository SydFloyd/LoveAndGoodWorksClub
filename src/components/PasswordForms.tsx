"use client";

import { useActionState, useId, useState } from "react";
import { setInitialPassword, signInWithPassword } from "@/app/account/actions";
import { minPasswordLength, maxPasswordLength, passwordHint } from "@/lib/password-policy";

export function PasswordField({
  create = false,
  label = "Password",
}: {
  create?: boolean;
  label?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={visible ? "text" : "password"}
        name={create ? "newPassword" : "password"}
        autoComplete={create ? "new-password" : "current-password"}
        minLength={create ? minPasswordLength : undefined}
        maxLength={maxPasswordLength}
        aria-describedby={create ? id + "-hint" : undefined}
        required
      />
      {create && <small id={id + "-hint"}>{passwordHint}</small>}
      <label className="show-password">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Show password
      </label>
    </div>
  );
}

export function PasswordSignIn() {
  const [state, action, pending] = useActionState(signInWithPassword, { email: "", message: "" });
  return (
    <form action={action} className="stack">
      <label>
        Email address
        <input
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          defaultValue={state.email}
          maxLength={254}
          required
        />
      </label>
      <PasswordField />
      {state.message && <p role="alert">{state.message}</p>}
      <button className="button-primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function FirstPasswordForm({ email }: { email: string }) {
  const [message, action, pending] = useActionState(setInitialPassword, "");
  return (
    <form action={action} className="stack">
      <label>
        Email address
        <input type="email" name="email" autoComplete="username" value={email} readOnly />
      </label>
      <PasswordField create label="New password" />
      {message && <p role="alert">{message}</p>}
      <button className="button-primary" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
