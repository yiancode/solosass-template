"use client";

import { ArrowRight, Languages, Menu, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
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
import { ThemeToggle } from "./theme-toggle";

export function Header() {
  const t = useTranslations("nav");
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const otherLocale = useLocale() === "zh" ? "en" : "zh";
  const [mobileOpen, setMobileOpen] = useState(false);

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
    <header className="site-header">
      <div className="site-width site-nav">
        <Brand />
        <nav className="hidden items-center min-[901px]:flex">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="transition-colors">
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-0.5 sm:gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("language")}
            title={t("language")}
            onClick={() => {
              setMobileOpen(false);
              router.replace(pathname + window.location.search + window.location.hash, {
                locale: otherLocale,
              });
            }}
          >
            <Languages aria-hidden="true" />
          </Button>
          <ThemeToggle />

          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={session.user.image || ""} alt={session.user.name} />
                    <AvatarFallback>{session.user.name?.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="flex items-center justify-start gap-2 p-2">
                  <div className="flex flex-col space-y-1 leading-none">
                    <p className="font-medium text-sm">{session.user.name}</p>
                    <p className="text-xs text-muted-foreground">{session.user.email}</p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">{t("dashboard")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings/billing">{t("settings")}</Link>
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
        <div className="min-[901px]:hidden border-t bg-background">
          <nav id="mobile-nav" className="site-width flex flex-col gap-1 py-3">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="py-2 text-sm text-muted-foreground hover:text-foreground"
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            {!session && (
              <div className="flex gap-2 pt-2 border-t mt-2">
                <Button variant="outline" size="sm" asChild className="flex-1">
                  <Link href="/sign-in">{t("signIn")}</Link>
                </Button>
                <Button size="sm" asChild className="flex-1">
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
