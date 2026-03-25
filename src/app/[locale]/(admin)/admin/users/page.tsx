import { format } from "date-fns";
import { count, desc, ilike, or } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminUserActions } from "@/components/admin/admin-user-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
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

  const params = await searchParams;
  const currentPage = Math.max(1, parseInt(params.page || "1", 10));
  const searchQuery = params.q || "";

  // Build where clause
  const whereClause = searchQuery
    ? or(
        ilike(user.name, `%${searchQuery}%`),
        ilike(user.email, `%${searchQuery}%`)
      )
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
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">{t("users")}</h2>
          <p className="text-muted-foreground mt-1">
            {t("totalUsersCount", { count: totalResult })}
          </p>
        </div>
      </div>

      {/* Search */}
      <form className="mb-4">
        <div className="flex gap-2 max-w-md">
          <input
            type="text"
            name="q"
            defaultValue={searchQuery}
            placeholder={t("searchPlaceholder")}
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" size="sm">
            {t("search")}
          </Button>
        </div>
      </form>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left px-4 py-3 font-medium">{t("user")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("role")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("status")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("joined")}</th>
              <th className="text-right px-4 py-3 font-medium">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t hover:bg-muted/20">
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${u.id}`} className="group">
                    <p className="font-medium group-hover:underline">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role}</Badge>
                </td>
                <td className="px-4 py-3">
                  {u.banned ? (
                    <Badge variant="destructive">{t("banned")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("active")}</Badge>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {format(u.createdAt, "MMM d, yyyy")}
                </td>
                <td className="px-4 py-3 text-right">
                  <AdminUserActions userId={u.id} role={u.role} banned={u.banned} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {currentPage > 1 && (
            <Button variant="outline" size="sm" asChild>
              <Link
                href={`/admin/users?page=${currentPage - 1}${searchQuery ? `&q=${searchQuery}` : ""}`}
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
                href={`/admin/users?page=${currentPage + 1}${searchQuery ? `&q=${searchQuery}` : ""}`}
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
