import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/dashboard/sidebar";
import { auth } from "@/lib/auth";
import { getWorkspaces } from "@/lib/organizations/active";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/sign-in");
  if (session.user.role !== "admin") redirect("/dashboard");

  const { organizations, active } = await getWorkspaces(session.user.id);

  return (
    <WorkspaceShell
      user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
      isAdmin={session.user.role === "admin"}
      workspaces={organizations.map(({ id, name }) => ({ id, name }))}
      activeWorkspaceId={active?.id ?? null}
    >
      {children}
    </WorkspaceShell>
  );
}
