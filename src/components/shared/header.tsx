"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { siteConfig } from "@/config/site.config";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { signOut, useSession } from "@/lib/auth/client";
import { Brand } from "./brand";
import { LanguageToggle } from "./language-toggle";
import { ThemeToggle } from "./theme-toggle";

export function Header() {
  const t = useTranslations("nav");
  const sidebar = useTranslations("sidebar");
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOutside = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setMobileOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setMobileOpen(false);
      trigger.current?.focus();
    };
    const desktop = window.matchMedia("(min-width: 901px)");
    const close = () => setMobileOpen(false);
    desktop.addEventListener("change", close);
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [mobileOpen]);

  const handleSignOut = async () => {
    await signOut({ fetchOptions: { onSuccess: () => router.push("/") } });
  };

  const navLinks = [
    { href: "/#features", label: t("features") },
    { href: pathname === "/" ? "/#pricing" : "/pricing", label: t("pricing") },
    { href: "/blog", label: t("blog") },
    { href: "/docs", label: t("docs") },
  ];

  return (
    <header ref={header} className="site-header">
      <div className="site-width site-nav">
        <Brand />
        <nav className="hidden items-center min-[901px]:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={
                pathname === link.href || pathname.startsWith(`${link.href}/`) ? "page" : undefined
              }
              className="transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-0 sm:gap-1">
          <LanguageToggle onSwitch={() => setMobileOpen(false)} />
          <ThemeToggle />

          {session && (
            <Button
              variant="outline"
              size="sm"
              asChild
              className="mx-2 hidden min-[901px]:inline-flex"
            >
              <Link href="/dashboard">
                {t("dashboard")}
                <ArrowRight />
              </Link>
            </Button>
          )}
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  aria-label={t("account")}
                  className="relative h-8 w-8 rounded-full"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={session.user.image || ""} alt={session.user.name} />
                    <AvatarFallback>{session.user.name?.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="flex items-center justify-start gap-2 p-2">
                  <div className="flex min-w-0 max-w-56 flex-col space-y-1 leading-none [overflow-wrap:anywhere]">
                    <p className="font-medium text-sm">{session.user.name}</p>
                    <p className="text-xs text-muted-foreground">{session.user.email}</p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">{t("dashboard")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings/billing" prefetch={false}>
                    {sidebar("billing")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings">{t("settings")}</Link>
                </DropdownMenuItem>
                {session.user.role === "admin" && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin/users">{t("admin")}</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive">
                  {t("signOut")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-2 min-[901px]:flex">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/sign-in">{t("signIn")}</Link>
              </Button>
              <Button size="sm" className="nav-signup" asChild>
                <Link href={siteConfig.landing.hero.ctaPrimary.href}>
                  {t("signUp")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}

          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="icon"
            ref={trigger}
            aria-label={t("menu")}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? "mobile-nav" : undefined}
            className="min-[901px]:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Mobile Nav */}
      {mobileOpen && (
        <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-var(--topbar))] overflow-auto overscroll-contain border-y bg-[var(--paper)] shadow-lg min-[901px]:hidden">
          <nav id="mobile-nav" className="site-width flex flex-col gap-1 py-3">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={
                  pathname === link.href || pathname.startsWith(`${link.href}/`)
                    ? "page"
                    : undefined
                }
                className="flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-[var(--soft-ink)] hover:bg-[var(--wash)]"
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            {!session && (
              <div className="flex gap-2 pt-2 border-t mt-2">
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="h-11 flex-1"
                  onClick={() => setMobileOpen(false)}
                >
                  <Link href="/sign-in">{t("signIn")}</Link>
                </Button>
                <Button
                  size="sm"
                  asChild
                  className="h-11 flex-1"
                  onClick={() => setMobileOpen(false)}
                >
                  <Link href={siteConfig.landing.hero.ctaPrimary.href}>{t("signUp")}</Link>
                </Button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
