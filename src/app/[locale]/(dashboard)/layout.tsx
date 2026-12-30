import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { auth } from "@/lib/auth";
import { getWorkspaces } from "@/lib/organizations/active";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/sign-in");
  }

  const { organizations, active } = await getWorkspaces(session.user.id);

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <DashboardSidebar
        userEmail={session.user.email}
        isAdmin={session.user.role === "admin"}
        workspaces={organizations.map(({ id, name }) => ({ id, name }))}
        activeWorkspaceId={active?.id ?? null}
      />
      <main className="min-w-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
