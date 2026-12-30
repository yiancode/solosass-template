import Link from "next/link";
import { type FeatureKey, filterNotFoundLinks } from "@/lib/features";

export default function NotFound() {
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-4 text-center">
      {/* Big 404 */}
      <p className="text-[120px] font-black leading-none text-foreground/8 select-none mb-4">404</p>

      {/* Icon */}
      <div className="mb-6 rounded-2xl bg-muted p-4">
        <svg
          aria-hidden="true"
          className="h-8 w-8 text-muted-foreground"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.182 16.318A4.486 4.486 0 0012.016 15a4.486 4.486 0 00-3.198 1.318M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm-.375 0h.008v.015h-.008V9.75zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75zm-.375 0h.008v.015h-.008V9.75z"
          />
        </svg>
      </div>

      {/* Heading */}
      <h1 className="text-2xl font-bold text-foreground mb-3">Page not found</h1>

      {/* Message */}
      <p className="max-w-sm text-muted-foreground text-sm leading-relaxed mb-8">
        The page you&apos;re looking for doesn&apos;t exist or has been moved. Check the URL or head
        back home.
      </p>

      {/* Suggestions */}
      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {filterNotFoundLinks([
          { label: "Dashboard", href: "/dashboard" },
          { label: "AI Chat", href: "/ai/chat", feature: "aiChat" as FeatureKey },
          { label: "Pricing", href: "/pricing" },
          { label: "Blog", href: "/blog" },
        ]).map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            {link.label}
          </Link>
        ))}
      </div>

      {/* CTA */}
      <Link
        href="/"
        className="inline-flex items-center justify-center rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-95 transition-all"
      >
        Back to Home
      </Link>
    </div>
  );
}
