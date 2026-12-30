"use client";

import {
  CreditCard,
  Gift,
  ImageIcon,
  Key,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  Ticket,
  Users,
  Webhook,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname as useNextPathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { NotificationBell } from "@/components/dashboard/notification-bell";
import {
  type WorkspaceOption,
  WorkspaceSwitcher,
} from "@/components/organizations/workspace-switcher";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { type FeatureKey, filterDashboardNavItems } from "@/lib/features";
import { cn } from "@/lib/utils";

interface SidebarProps {
  userEmail: string;
  isAdmin: boolean;
  workspaces: WorkspaceOption[];
  activeWorkspaceId: string | null;
}

const getNavItems = (isAdmin: boolean, t: (key: string) => string) =>
  filterDashboardNavItems([
    { href: "/dashboard", label: t("dashboard"), icon: LayoutDashboard, exact: true },
    {
      href: "/ai/chat",
      label: t("aiChat"),
      icon: MessageSquare,
      exact: false,
      feature: "aiChat" as FeatureKey,
    },
    {
      href: "/ai/image",
      label: t("aiImage"),
      icon: ImageIcon,
      exact: false,
      feature: "aiImage" as FeatureKey,
    },
    { href: "/settings/billing", label: t("billing"), icon: CreditCard, exact: true },
    { href: "/settings/team", label: t("team"), icon: Users, exact: true },
    ...(siteConfig.referrals.enabled
      ? [{ href: "/settings/referrals", label: t("referrals"), icon: Gift, exact: true }]
      : []),
    { href: "/settings/api-keys", label: t("apiKeys"), icon: Key, exact: true },
    { href: "/settings", label: t("settings"), icon: Settings, exact: true },
    ...(isAdmin
      ? [
          { href: "/admin", label: t("admin"), icon: Shield, exact: true },
          { href: "/admin/coupons", label: t("coupons"), icon: Ticket, exact: true },
          { href: "/admin/webhooks", label: t("webhooks"), icon: Webhook, exact: true },
        ]
      : []),
  ]);

function NavLinks({
  items,
  pathname,
  onNavigate,
}: {
  items: ReturnType<typeof getNavItems>;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      {items.map(({ href, label, icon: Icon, exact }) => {
        const isActive = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-accent text-accent-foreground font-medium"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </>
  );
}

export function DashboardSidebar({
  userEmail,
  isAdmin,
  workspaces,
  activeWorkspaceId,
}: SidebarProps) {
  const t = useTranslations("sidebar");
  const rawPathname = useNextPathname();
  // Strip locale prefix: /zh/dashboard → /dashboard, /dashboard → /dashboard
  const pathname = rawPathname.replace(/^\/(zh|en)/, "") || "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = getNavItems(isAdmin, t);

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden flex items-center justify-between border-b px-4 h-14 bg-background">
        <Link href="/" className="font-bold text-lg">
          {siteConfig.name}
        </Link>
        <div className="flex items-center gap-1">
          <NotificationBell />
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-background border-r flex flex-col">
            <div className="flex h-14 items-center justify-between border-b px-4">
              <Link href="/" className="font-bold text-lg" onClick={() => setMobileOpen(false)}>
                {siteConfig.name}
              </Link>
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="px-3 pt-4">
              <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              <NavLinks
                items={navItems}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
              />
            </nav>
            <div className="border-t p-4">
              <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-56 flex-col border-r bg-muted/20 flex-shrink-0">
        <div className="flex h-14 items-center justify-between border-b px-4">
          <Link href="/" className="font-bold text-lg">
            {siteConfig.name}
          </Link>
          <NotificationBell />
        </div>
        <div className="px-3 pt-4">
          <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <NavLinks items={navItems} pathname={pathname} />
        </nav>
        <div className="border-t p-4">
          <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
        </div>
      </aside>
    </>
  );
}
