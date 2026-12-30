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
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { NotificationBell } from "@/components/dashboard/notification-bell";
import {
  type WorkspaceOption,
  WorkspaceSwitcher,
} from "@/components/organizations/workspace-switcher";
import { Brand } from "@/components/shared/brand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { siteConfig } from "@/config/site.config";
import { Link, usePathname } from "@/i18n/navigation";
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
            aria-current={isActive ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "flex min-h-11 md:min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-brand/10 text-brand font-semibold"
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
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = getNavItems(isAdmin, t);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const navigation = (
    <>
      <div className="px-3 pt-4">
        <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
      </div>
      <nav aria-label={t("navigation")} className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <NavLinks items={navItems} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
      </nav>
      <p className="border-t p-4 text-xs text-muted-foreground truncate" title={userEmail}>
        {userEmail}
      </p>
    </>
  );

  return (
    <aside className="shrink-0 bg-background md:sticky md:top-0 md:flex md:h-dvh md:w-56 md:flex-col md:border-r md:bg-muted/20">
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <Brand compact />
        <div className="flex items-center gap-1">
          <NotificationBell />
          <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-10 md:hidden"
                aria-label={t("navigation")}
              >
                <Menu />
              </Button>
            </DialogTrigger>
            <DialogContent
              aria-describedby={undefined}
              className="left-0 top-0 flex h-dvh max-h-dvh w-72 max-w-[85vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
            >
              <DialogTitle className="sr-only">{t("navigation")}</DialogTitle>
              <div className="flex h-14 shrink-0 items-center border-b px-4">
                <Brand compact />
              </div>
              {navigation}
            </DialogContent>
          </Dialog>
        </div>
      </div>
      <div className="hidden min-h-0 flex-1 flex-col md:flex">{navigation}</div>
    </aside>
  );
}
