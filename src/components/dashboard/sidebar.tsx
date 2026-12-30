"use client";

import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  ChevronsUpDown,
  CornerDownLeft,
  CreditCard,
  Gift,
  ImageIcon,
  KeyRound,
  LayoutGrid,
  LogOut,
  type LucideIcon,
  Menu,
  MessageSquare,
  PanelLeft,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  UsersRound,
  Webhook,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { matchDestinations } from "@/components/dashboard/jump-search";
import { NotificationBell } from "@/components/dashboard/notification-bell";
import {
  type WorkspaceOption,
  WorkspaceSwitcher,
} from "@/components/organizations/workspace-switcher";
import { Brand } from "@/components/shared/brand";
import { LanguageToggle } from "@/components/shared/language-toggle";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { siteConfig } from "@/config/site.config";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { signOut } from "@/lib/auth/client";
import { isFeatureEnabled } from "@/lib/features";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon };

// These pages reconcile subscription expiry on entry. Load them only on navigation.
function linkPrefetch(href: string) {
  return href === "/settings/billing" || href === "/admin" ? false : undefined;
}
type Props = {
  children: ReactNode;
  user: { name: string; email: string; image?: string | null };
  isAdmin: boolean;
  workspaces: WorkspaceOption[];
  activeWorkspaceId: string | null;
};

function JumpMenu({ items }: { items: Item[] }) {
  const t = useTranslations("sidebar");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const matches = matchDestinations(items, query);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !event.repeat &&
        !event.isComposing &&
        !document.querySelector("[role=dialog]")
      ) {
        event.preventDefault();
        setQuery("");
        setOpen(true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="size-10 p-0 lg:h-9 lg:w-48 lg:justify-start lg:border lg:bg-background lg:px-3 lg:text-xs lg:text-muted-foreground"
          aria-label={t("jump")}
        >
          <Search />
          <span className="hidden lg:block">{t("jump")}</span>
          <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-sans text-[11px] lg:inline">
            ⌘ K
          </kbd>
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="gap-0 p-0"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const list = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input,a"));
          list[
            (list.indexOf(document.activeElement as HTMLElement) +
              (event.key === "ArrowDown" ? 1 : -1) +
              list.length) %
              list.length
          ]?.focus();
        }}
      >
        <DialogTitle className="sr-only">{t("jump")}</DialogTitle>
        <div className="flex items-center gap-3 border-b px-4 pr-12">
          <Search className="size-4 text-muted-foreground" />
          <input
            className="h-14 min-w-0 flex-1 outline-none sm:text-sm"
            type="search"
            aria-label={t("jump")}
            placeholder={t("jump")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && matches[0]) {
                setOpen(false);
                router.push(matches[0].href);
              }
            }}
          />
        </div>
        <div
          key={query}
          className="group/results max-h-[min(58dvh,26rem)] overflow-y-auto overscroll-contain p-2"
        >
          {matches.length === 0 && (
            <output className="block p-5 text-center text-sm text-muted-foreground">
              {t("notFound")}
            </output>
          )}
          {matches.map(({ href, label, icon: Icon }, index) => (
            <Link
              key={href}
              href={href}
              prefetch={linkPrefetch(href)}
              onClick={() => setOpen(false)}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-muted focus:bg-accent",
                index === 0 && "group-[:not(:focus-within):not(:hover)]/results:bg-accent"
              )}
            >
              <Icon className="size-4 text-brand" />
              {label}
              {index === 0 ? (
                <CornerDownLeft
                  aria-hidden="true"
                  className="ml-auto size-4 text-muted-foreground"
                />
              ) : (
                <ChevronRight className="ml-auto size-4 text-muted-foreground" />
              )}
            </Link>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function WorkspaceShell({ children, user, isAdmin, workspaces, activeWorkspaceId }: Props) {
  const t = useTranslations("sidebar"),
    nav = useTranslations("nav"),
    admin = useTranslations("admin");
  const pathname = usePathname();
  const router = useRouter();
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const groups: { title: string; items: Item[] }[] = [
    {
      title: t("workspace"),
      items: [
        { href: "/dashboard", label: t("dashboard"), icon: LayoutGrid },
        ...(isFeatureEnabled("aiChat")
          ? [{ href: "/ai/chat", label: t("aiChat"), icon: MessageSquare }]
          : []),
        ...(isFeatureEnabled("aiImage")
          ? [{ href: "/ai/image", label: t("aiImage"), icon: ImageIcon }]
          : []),
      ],
    },
    {
      title: t("account"),
      items: [
        { href: "/settings/billing", label: t("billing"), icon: CreditCard },
        { href: "/settings/team", label: t("team"), icon: Users },
        ...(siteConfig.referrals.enabled
          ? [{ href: "/settings/referrals", label: t("referrals"), icon: Gift }]
          : []),
        { href: "/settings/api-keys", label: t("apiKeys"), icon: KeyRound },
        { href: "/settings", label: t("settings"), icon: Settings },
      ],
    },
  ];
  if (isAdmin)
    groups.push({
      title: t("admin"),
      items: [
        { href: "/admin", label: admin("overview"), icon: ShieldCheck },
        { href: "/admin/users", label: admin("users"), icon: UsersRound },
        { href: "/admin/coupons", label: t("coupons"), icon: Ticket },
        { href: "/admin/webhooks", label: t("webhooks"), icon: Webhook },
      ],
    });
  const active = (item: Item) =>
    pathname === item.href ||
    (item.href === "/admin/users" && pathname.startsWith("/admin/users/"));
  const group = groups.find((g) => g.items.some(active));
  const current = group?.items.find(active);
  const docs = { href: "/docs", label: nav("docs"), icon: BookOpen };
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const close = () => {
      if (desktop.matches) setMobile(false);
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const closeMobile = () => setMobile(false);
  const navigation = (
    <>
      <div className="flex h-16 shrink-0 items-center px-5">
        <Brand compact />
      </div>
      <div className="px-3 pb-2 pt-1">
        <WorkspaceSwitcher
          onSelect={closeMobile}
          workspaces={workspaces}
          activeId={activeWorkspaceId}
        />
      </div>
      <nav
        className="flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-1 md:space-y-5 md:py-3"
        aria-label={t("navigation")}
      >
        {groups.map((section) => (
          <div key={section.title}>
            <p className="mb-1 px-3 text-[11px] font-medium tracking-wide text-muted-foreground md:mb-1.5">
              {section.title}
            </p>
            {section.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={linkPrefetch(item.href)}
                aria-current={active(item) ? "page" : undefined}
                onClick={closeMobile}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors md:mb-0.5 md:min-h-9",
                  active(item)
                    ? "bg-brand/[.085] font-semibold text-brand"
                    : "text-foreground/75 hover:bg-accent hover:text-foreground"
                )}
              >
                <item.icon className="size-[17px] shrink-0" strokeWidth={1.75} />
                {item.label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t p-3 max-md:pt-1 md:border-t-0">
        <div className="flex items-center md:mb-2">
          <Link
            href={docs.href}
            className="flex flex-1 min-h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent"
            onClick={closeMobile}
          >
            <BookOpen className="size-4" />
            {docs.label}
            <ArrowUpRight className="ml-auto size-3.5" />
          </Link>
          <div className="sm:hidden">
            <LanguageToggle onSwitch={closeMobile} />
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex w-full items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 text-left hover:border-brand/40"
            aria-label={nav("account")}
          >
            <Avatar className="size-8">
              <AvatarImage src={user.image || undefined} alt="" />
              <AvatarFallback className="bg-brand/10 font-medium text-brand">
                {(user.name || user.email).slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[13px] font-semibold">{user.name}</span>
              <span className="truncate text-[11px] text-muted-foreground">{user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <DropdownMenuItem asChild>
              <Link href="/settings" onClick={closeMobile}>
                <Settings />
                {t("settings")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings/billing" prefetch={false} onClick={closeMobile}>
                <CreditCard />
                {t("billing")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => void signOut({ fetchOptions: { onSuccess: () => router.push("/") } })}
            >
              <LogOut />
              {nav("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
  return (
    <div className="workspace flex min-h-dvh">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-sidebar xl:w-60",
          !collapsed && "md:flex"
        )}
      >
        {navigation}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 min-[365px]:gap-2 border-b bg-background/95 px-2 min-[365px]:px-3 backdrop-blur-md md:h-16 md:px-6">
          <Dialog open={mobile} onOpenChange={setMobile}>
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
              className="left-0 top-0 flex h-dvh max-h-dvh w-72 max-w-[89vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-sidebar p-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
            >
              <DialogTitle className="sr-only">{t("navigation")}</DialogTitle>
              {navigation}
            </DialogContent>
          </Dialog>
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={t("navigation")}
          >
            <PanelLeft />
          </Button>
          <div className="hidden min-w-0 items-center gap-2 border-l pl-4 text-[13px] md:flex">
            <span className="shrink-0 text-muted-foreground">{group?.title}</span>
            <ChevronRight className="size-3 shrink-0 text-muted-foreground/70" />
            <span className="truncate font-medium">{current?.label}</span>
          </div>
          <div className="min-w-0 md:hidden">
            <Brand compact />
          </div>
          <div className="ml-auto flex shrink-0 items-center text-muted-foreground md:gap-1">
            <JumpMenu items={[...groups.flatMap((s) => s.items), docs]} />
            <div className="hidden sm:block">
              <LanguageToggle />
            </div>
            <ThemeToggle />
            <NotificationBell />
          </div>
        </header>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
