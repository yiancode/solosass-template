"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEventHandler, type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** No native GET or edits that React would discard while the page hydrates. */
export function CredentialForm({
  children,
  onSubmit,
  busy,
  error,
}: {
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  busy: boolean;
  error?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      method="post"
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSubmit(e);
      }}
    >
      <fieldset
        className="space-y-5 min-w-0 [&_input]:h-11 [&_input]:bg-background"
        disabled={!ready || busy}
      >
        {error && (
          <p
            className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"
            role="alert"
          >
            {error}
          </p>
        )}
        {children}
      </fieldset>
    </form>
  );
}

export function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const t = useTranslations("auth");
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className="h-11 pr-12"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Button
        variant="ghost"
        size="icon"
        type="button"
        className="absolute right-0 top-0 size-11 text-muted-foreground"
        aria-label={t(visible ? "hidePassword" : "showPassword")}
        aria-controls={props.id}
        disabled={props.disabled}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}
