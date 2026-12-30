"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface SidebarDoc {
  slugAsParams: string;
  title: string;
}

interface SidebarSection {
  title: string;
  docs: SidebarDoc[];
}

interface DocsSidebarProps {
  sections: SidebarSection[];
  locale: string;
}

export function DocsSidebar({ sections, locale }: DocsSidebarProps) {
  const t = useTranslations("docs");
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const prefix = locale === "en" ? "" : `/${locale}`;

  const nav = (
    <nav aria-label={t("menu")} className="space-y-6">
      {sections.map((section) => (
        <div key={section.title}>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {section.title}
          </h4>
          <ul className="space-y-1">
            {section.docs.map((doc) => {
              const href = `${prefix}/docs/${doc.slugAsParams}`;
              const isActive = pathname === href;
              return (
                <li key={doc.slugAsParams}>
                  <Link
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "block rounded-md px-3 py-3 lg:py-2 text-sm transition-colors",
                      isActive
                        ? "bg-brand/10 font-medium text-brand"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {doc.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 flex min-h-11 gap-2 px-4 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground shadow-sm lg:hidden">
          <Menu className="size-4" />
          {t("menu")}
        </DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className="left-0 top-0 h-dvh max-h-dvh w-72 translate-x-0 translate-y-0 content-start rounded-none border-none p-6"
        >
          <DialogTitle>{t("menu")}</DialogTitle>
          {nav}
        </DialogContent>
      </Dialog>
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-5rem)] overflow-y-auto pr-4">{nav}</div>
      </aside>
    </>
  );
}
