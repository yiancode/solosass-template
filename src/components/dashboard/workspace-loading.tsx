import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

export async function WorkspaceLoading({ admin = false }: { admin?: boolean }) {
  const t = await getTranslations("common");
  return (
    <div className="workspace-page space-y-5 animate-pulse">
      <output className="sr-only">{t("loading")}</output>
      <div className={admin ? "space-y-3" : "surface p-6 sm:p-8 space-y-3"}>
        <div className="h-8 w-52 max-w-full rounded-md bg-muted" />
        <div className="h-4 w-60 max-w-full rounded bg-muted" />
        {!admin && <div className="h-10 w-32 mt-6 rounded-lg bg-muted" />}
      </div>
      <div className={cn("ledger grid grid-cols-2", admin ? "lg:grid-cols-4" : "sm:grid-cols-3")}>
        {(admin
          ? ["users", "subscriptions", "requests", "revenue"]
          : ["credits", "usage", "plan"]
        ).map((key) => (
          <div
            key={key}
            className={cn("p-4 lg:p-6 space-y-3", key === "credits" && "max-sm:col-span-2")}
          >
            <div className="h-4 w-16 rounded bg-muted" />
            <div className="h-8 w-12 rounded bg-muted" />
            <div className="h-4 w-24 max-w-full rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {["activity", "details"].map((key) => (
          <div key={key} className="surface h-64 p-6">
            <div className="h-6 w-28 rounded-md bg-muted" />
            <div className="mt-6 h-36 rounded-lg bg-muted/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
