"use client";

import { type FormEventHandler, type ReactNode, useEffect, useState } from "react";

/** No native GET or edits that React would discard while the page hydrates. */
export function CredentialForm({
  children,
  onSubmit,
  busy,
}: {
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  busy: boolean;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSubmit(e);
      }}
    >
      <fieldset className="space-y-4 min-w-0" disabled={!ready || busy}>
        {children}
      </fieldset>
    </form>
  );
}
