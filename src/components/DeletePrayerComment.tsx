"use client";

import { useId, useRef } from "react";
import { useFormStatus } from "react-dom";

function ConfirmDelete() {
  const { pending } = useFormStatus();
  return (
    <button className="button-primary" type="submit" disabled={pending}>
      {pending ? "Deleting…" : "Delete comment"}
    </button>
  );
}

export function DeletePrayerComment({ action }: { action: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button className="comment-delete" type="button" onClick={() => dialog.current?.showModal()}>
        Delete my comment
      </button>
      <dialog className="comment-dialog" ref={dialog} aria-labelledby={titleId}>
        <form action={action} className="stack">
          <h3 id={titleId}>Delete your prayer comment?</h3>
          <p>This permanently removes it from this prayer list.</p>
          <div className="action-row">
            <button className="button-outline" type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <ConfirmDelete />
          </div>
        </form>
      </dialog>
    </>
  );
}
