"use client";
import { Loader2, Trash2, TriangleAlert } from "lucide-react";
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
  confirmLabel,
  className,
}: {
  title: string;
  description: string;
  disabled: boolean;
  className?: string;
  onConfirm: () => Promise<boolean>;
  confirmLabel?: string;
}) {
  const common = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!disabled) {
          setFailed(false);
          setOpen(v);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={title}
          disabled={disabled}
          className={cn(
            "size-10 max-sm:size-11 text-muted-foreground hover:bg-destructive/5 hover:text-destructive",
            className
          )}
        >
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent aria-busy={disabled} className="sm:max-w-md">
        <DialogHeader>
          <TriangleAlert
            aria-hidden="true"
            className="mb-2 size-10 rounded-xl bg-destructive/10 p-2.5 text-destructive"
          />
          <DialogTitle className="[overflow-wrap:anywhere]">{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{description}</DialogDescription>
        </DialogHeader>
        {failed && (
          <p className="form-issue" role="alert">
            {common("operationFailed")}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={disabled} onClick={() => setOpen(false)}>
            {common("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={disabled}
            onClick={async () => {
              setFailed(false);
              try {
                if ((await onConfirm()) === false) setFailed(true);
                else setOpen(false);
              } catch {
                setFailed(true);
              }
            }}
          >
            {disabled && <Loader2 className="animate-spin" />}
            {confirmLabel ?? common("delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
