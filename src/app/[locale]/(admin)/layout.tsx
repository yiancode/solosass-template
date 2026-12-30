import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const nav = await getTranslations("nav");
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/sign-in");
  if (session.user.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 flex flex-wrap items-center justify-between gap-x-3">
          <nav aria-label={t("title")} className="flex items-center gap-1">
            <span className="font-bold text-sm sm:mr-4 py-4">{t("title")}</span>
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
          </nav>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden md:inline-block max-w-52 truncate text-muted-foreground">
              {session.user.email}
            </span>
            <Link className="py-3 font-medium hover:underline" href="/dashboard">
              {nav("dashboard")}
            </Link>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
