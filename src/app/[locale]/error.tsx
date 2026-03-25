"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Error Page]", error);
  }, [error]);

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-4 text-center">
      {/* Error code badge */}
      <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-destructive/20 bg-destructive/5 px-4 py-1.5">
        <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
        <span className="text-xs font-medium text-destructive uppercase tracking-wider">
          Error
        </span>
      </div>

      {/* Big number */}
      <p className="text-[96px] font-black leading-none text-foreground/10 select-none mb-2">
        500
      </p>

      {/* Heading */}
      <h1 className="text-2xl font-bold text-foreground mb-3">Something went wrong</h1>

      {/* Message */}
      <p className="max-w-md text-muted-foreground text-sm leading-relaxed mb-2">
        {error.message || "An unexpected error occurred. Our team has been notified."}
      </p>

      {/* Digest */}
      {error.digest && (
        <p className="text-xs text-muted-foreground/60 font-mono mb-8">
          Error ID: {error.digest}
        </p>
      )}

      {!error.digest && <div className="mb-8" />}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <button
          onClick={reset}
          className="inline-flex items-center justify-center rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-95 transition-all"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-6 py-2.5 text-sm font-medium text-foreground hover:bg-muted active:scale-95 transition-all"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
