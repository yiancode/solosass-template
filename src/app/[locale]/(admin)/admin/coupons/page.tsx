import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminCouponsManager } from "@/components/admin/coupons-manager";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/");

  return (
    <div className="p-6 max-w-3xl">
      <AdminCouponsManager />
    </div>
  );
}
