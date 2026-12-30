import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Metric({
  label,
  icon: Icon,
  value,
  children,
  className,
}: {
  label: string;
  icon: LucideIcon;
  value: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-2.5 p-4 [overflow-wrap:anywhere] lg:p-6", className)}
    >
      <dt className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-auto text-[1.65rem] font-semibold leading-tight tracking-tight tabular-nums lg:text-[2rem]">
        {value}
      </dd>
      <dd className="text-xs leading-5 text-muted-foreground">{children}</dd>
    </div>
  );
}
