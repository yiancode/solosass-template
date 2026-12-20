import Image from "next/image";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

export function Brand() {
  return (
    <Link href="/" className="site-brand">
      <Image src="/landing/mark.svg" width={42} height={24} alt="" />
      {siteConfig.name}
    </Link>
  );
}
