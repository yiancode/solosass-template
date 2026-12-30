import Image from "next/image";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className={
        compact
          ? "inline-flex items-center gap-2 text-lg font-bold tracking-tight [&_img]:w-7 dark:[&_img]:brightness-150"
          : "site-brand"
      }
    >
      <Image src="/landing/mark.svg" width={42} height={24} alt="" />
      {siteConfig.name}
    </Link>
  );
}
