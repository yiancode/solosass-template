import { count, desc, ilike, or } from "drizzle-orm";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminUserActions } from "@/components/admin/admin-user-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("users") };
}

const PAGE_SIZE = 20;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");

  const formatValue = await getFormatter();
  const params = await searchParams;
  const page = Number(params.page);
  const currentPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const searchQuery = typeof params.q === "string" ? params.q : "";
  const filters = new URLSearchParams();
  if (currentPage > 1) filters.set("page", String(currentPage));
  if (searchQuery) filters.set("q", searchQuery);
  const suffix = filters.size ? `?${filters}` : "";

  // Build where clause
  const whereClause = searchQuery
    ? or(ilike(user.name, `%${searchQuery}%`), ilike(user.email, `%${searchQuery}%`))
    : undefined;

  // Get total + page data
  const [totalResult, users] = await Promise.all([
    db
      .select({ count: count() })
      .from(user)
      .where(whereClause)
      .then((r) => r[0].count),
    db
      .select()
      .from(user)
      .where(whereClause)
      .orderBy(desc(user.createdAt))
      .limit(PAGE_SIZE)
      .offset((currentPage - 1) * PAGE_SIZE),
  ]);

  const totalPages = Math.ceil(totalResult / PAGE_SIZE);

  return (
    <div className="workspace-page">
      <div className="page-heading mb-6">
        <div>
          <h1>{t("users")}</h1>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 text-muted-foreground">
            {t("totalUsersCount", { count: totalResult })}
            {searchQuery && totalResult > 0 && (
              <Link
                className="inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
                href="/admin/users"
              >
                {t("clearSearch")}
              </Link>
            )}
          </p>
        </div>
      </div>

      {/* Search */}
      <search>
        <form className="mb-4">
          <div className="flex gap-2 max-w-lg">
            <div className="relative flex min-w-0 flex-1 items-center">
              <Search className="absolute left-3 size-4 text-muted-foreground" />
              <input
                type="search"
                aria-label={t("searchPlaceholder")}
                name="q"
                key={searchQuery}
                defaultValue={searchQuery}
                placeholder={t("searchPlaceholder")}
                className="min-w-0 flex-1 rounded-xl border border-input bg-background pl-10 pr-3 py-2 text-base sm:text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>{" "}
            <Button type="submit" className="h-auto min-h-10 rounded-xl">
              {t("search")}
            </Button>
          </div>
        </form>
      </search>

      <div className="surface overflow-hidden">
        {users.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <output className="block text-sm text-muted-foreground">{t("noUsers")}</output>
            <Button asChild variant="link" className="mt-2">
              <Link href="/admin/users">{t("clearSearch")}</Link>
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm max-lg:block">
            <thead className="max-lg:sr-only bg-muted/50">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("user")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("role")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("status")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("joined")}</th>
                <th className="text-right px-4 py-3 font-medium">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="max-lg:block max-lg:divide-y">
              {users.map((u) => (
                <tr
                  key={u.id}
                  className="border-t hover:bg-muted/20 max-lg:grid max-lg:grid-cols-[auto_auto_1fr_auto] max-lg:items-center max-lg:gap-x-2 max-lg:gap-y-3 max-lg:p-4 max-lg:border-t-0 max-lg:[&>td]:p-0"
                >
                  <td className="min-w-0 [overflow-wrap:anywhere] max-lg:col-span-3 px-4 py-3">
                    <Link
                      href={`/admin/users/${encodeURIComponent(u.id)}${suffix}`}
                      prefetch={false}
                      className="group flex items-center gap-3"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-brand/10 font-medium text-brand"
                      >
                        {(u.name || u.email).slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p
                          className="font-medium group-hover:underline max-lg:truncate"
                          title={u.name}
                        >
                          {u.name}
                        </p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                      {u.role === "admin" ? t("adminRole") : u.role === "user" ? t("user") : u.role}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {u.banned ? (
                      <Badge variant="destructive">{t("banned")}</Badge>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        {t("active")}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-lg:col-span-2 max-lg:text-right max-lg:text-xs">
                    <span className="sr-only">{t("joined")} </span>
                    {formatValue.dateTime(u.createdAt, { dateStyle: "medium", timeZone: "UTC" })}
                  </td>
                  <td className="px-4 py-3 text-right max-lg:col-start-4 max-lg:row-start-1">
                    <AdminUserActions
                      email={u.email}
                      detailHref={`/admin/users/${encodeURIComponent(u.id)}${suffix}`}
                      name={u.name || u.email}
                      userId={u.id}
                      role={u.role}
                      banned={u.banned}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {currentPage > 1 && (
            <Button variant="outline" size="sm" className="max-md:min-h-11" asChild>
              <Link
                href={`/admin/users?page=${currentPage - 1}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}`}
              >
                {t("previous")}
              </Link>
            </Button>
          )}
          <span className="text-sm text-muted-foreground">
            {t("pageOf", { page: currentPage, total: totalPages })}
          </span>
          {currentPage < totalPages && (
            <Button variant="outline" size="sm" className="max-md:min-h-11" asChild>
              <Link
                href={`/admin/users?page=${currentPage + 1}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}`}
              >
                {t("next")}
              </Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
