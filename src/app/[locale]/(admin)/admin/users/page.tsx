import { count, desc, ilike, or } from "drizzle-orm";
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

export const metadata: Metadata = { title: "Admin - Users" };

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
  const currentPage = Math.max(1, parseInt(params.page || "1", 10));
  const searchQuery = params.q || "";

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
    <div className="mx-auto max-w-7xl px-4 py-6 sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("users")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("totalUsersCount", { count: totalResult })}
          </p>
        </div>
      </div>

      {/* Search */}
      <search>
        <form className="mb-5">
          <div className="flex gap-2 max-w-md">
            <input
              type="search"
              aria-label={t("searchPlaceholder")}
              name="q"
              defaultValue={searchQuery}
              placeholder={t("searchPlaceholder")}
              className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" className="h-auto min-h-10">
              {t("search")}
            </Button>
          </div>
        </form>
      </search>

      <div className="rounded-xl border overflow-hidden">
        {users.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <output className="block text-sm text-muted-foreground">{t("noUsers")}</output>
            <Button asChild variant="link" className="mt-2">
              <Link href="/admin/users">{t("clearSearch")}</Link>
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm max-md:block">
            <thead className="max-md:sr-only bg-muted/50">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("user")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("role")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("status")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("joined")}</th>
                <th className="text-right px-4 py-3 font-medium">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="max-md:block max-md:divide-y">
              {users.map((u) => (
                <tr
                  key={u.id}
                  className="border-t hover:bg-muted/20 max-md:grid max-md:grid-cols-[auto_auto_1fr_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-3 max-md:p-4 max-md:border-t-0 max-md:[&>td]:p-0"
                >
                  <td className="min-w-0 [overflow-wrap:anywhere] max-md:col-span-3 px-4 py-3">
                    <Link href={`/admin/users/${u.id}`} className="group">
                      <p className="font-medium group-hover:underline">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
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
                      <Badge variant="outline">{t("active")}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-md:col-span-2 max-md:text-right max-md:text-xs">
                    <span className="sr-only">{t("joined")} </span>
                    {formatValue.dateTime(u.createdAt, { dateStyle: "medium", timeZone: "UTC" })}
                  </td>
                  <td className="px-4 py-3 text-right max-md:col-start-4 max-md:row-start-1">
                    <AdminUserActions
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
            <Button variant="outline" size="sm" asChild>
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
            <Button variant="outline" size="sm" asChild>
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
