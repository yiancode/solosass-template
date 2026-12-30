import Image from "next/image";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function Brand({ compact = false }: { compact?: boolean }) {
  const custom = siteConfig.name !== "SoloSaaS";
  return (
    <Link
      href="/"
      aria-label={siteConfig.name}
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded font-semibold",
        compact ? "text-lg" : "text-xl"
      )}
    >
      {custom ? (
        <>
          <Image src="/brand/peak.svg" alt="" width={28} height={28} />
          {siteConfig.name}
        </>
      ) : (
        <span
          className={cn(
            "relative block aspect-[810/146]",
            compact ? "w-[min(34vw,137px)]" : "w-[142px] sm:w-[160px]"
          )}
        >
          <Image src="/brand/signature.svg" unoptimized alt="" fill className="dark:hidden" />
          <Image
            src="/brand/signature-dark.svg"
            unoptimized
            alt=""
            fill
            className="hidden dark:block"
          />
        </span>
      )}
    </Link>
  );
}
