"use client";
import { Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function RemoveDialog({
  title,
  description,
  disabled,
  onConfirm,
  className,
}: {
  title: string;
  description: string;
  disabled: boolean;
  className?: string;
  onConfirm: () => Promise<void>;
}) {
  const common = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!disabled) setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={title}
          disabled={disabled}
          className={cn(
            "size-10 text-muted-foreground hover:bg-destructive/5 hover:text-destructive",
            className
          )}
        >
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={disabled} onClick={() => setOpen(false)}>
            {common("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={disabled}
            onClick={async () => {
              await onConfirm();
              setOpen(false);
            }}
          >
            {disabled && <Loader2 className="animate-spin" />}
            {common("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
