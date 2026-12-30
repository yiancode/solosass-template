"use client";

import { Building2, Check, ChevronsUpDown, Plus, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";
import { setActiveWorkspace } from "./active-workspace";

export interface WorkspaceOption {
  id: string;
  name: string;
}

export function WorkspaceSwitcher({
  workspaces,
  activeId,
  onSelect,
}: {
  workspaces: WorkspaceOption[];
  activeId: string | null;
  onSelect?: () => void;
}) {
  const t = useTranslations("team");
  const router = useRouter();
  const active = workspaces.find((workspace) => workspace.id === activeId);

  function select(id: string | null) {
    setActiveWorkspace(id);
    onSelect?.();
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-10 w-full justify-between"
          aria-label={t("switchWorkspace")}
        >
          <span className="flex min-w-0 items-center gap-2">
            {active ? <Building2 className="h-4 w-4" /> : <User className="h-4 w-4" />}
            <span className="truncate">{active?.name ?? t("personal")}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuItem onSelect={() => select(null)}>
          <User className="mr-2 h-4 w-4" />
          <span className="flex-1">{t("personal")}</span>
          {!active && <Check className="h-4 w-4" />}
        </DropdownMenuItem>
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.id} onSelect={() => select(workspace.id)}>
            <Building2 className="mr-2 h-4 w-4" />
            <span className="flex-1 truncate">{workspace.name}</span>
            {workspace.id === activeId && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            onSelect?.();
            router.push("/settings/team");
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          {t("manage")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
