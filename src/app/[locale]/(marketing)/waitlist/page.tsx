import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WaitlistForm } from "@/components/growth/waitlist-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("waitlist");
  return { title: t("title"), description: t("subtitle") };
}

export default async function WaitlistPage() {
  const t = await getTranslations("waitlist");
  return (
    <section className="container mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{t("title")}</h1>
      <p className="mt-4 text-lg text-muted-foreground">{t("subtitle")}</p>
      <WaitlistForm source="waitlist-page" className="mx-auto mt-8 max-w-md text-left" />
    </section>
  );
}
