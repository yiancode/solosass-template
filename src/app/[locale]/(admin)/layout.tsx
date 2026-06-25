import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/sign-in");
  if (session.user.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-screen">
      <div className="border-b px-6 py-0 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="font-bold text-sm mr-4 py-4">{t("title")}</span>
          <Link
            href="/admin"
            className="px-3 py-4 text-sm text-muted-foreground hover:text-foreground border-b-2 border-transparent hover:border-foreground transition-colors"
          >
            {t("overview")}
          </Link>
          <Link
            href="/admin/users"
            className="px-3 py-4 text-sm text-muted-foreground hover:text-foreground border-b-2 border-transparent hover:border-foreground transition-colors"
          >
            {t("users")}
          </Link>
        </div>
        <span className="text-sm text-muted-foreground">{session.user.email}</span>
      </div>
      <main>{children}</main>
    </div>
  );
}
