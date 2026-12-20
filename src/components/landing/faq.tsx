import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { FaqJsonLd } from "@/components/seo/json-ld";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

export async function FAQ() {
  const t = await getTranslations("landing");
  const items = siteConfig.landing.faq.map((key) => ({
    question: t(`faq.${key}.question`),
    answer: t(`faq.${key}.answer`),
  }));

  return (
    <section className="site-width questions" aria-labelledby="faq-title">
      <FaqJsonLd items={items} />
      <div>
        <h2 id="faq-title">{t("faqTitle")}</h2>
        <Link className="kit-link" href="/docs/getting-started">
          {t("quickstart")} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <Accordion type="single" collapsible className="border-t">
        {items.map(({ question, answer }) => (
          <AccordionItem key={question} value={question}>
            <AccordionTrigger className="gap-6 py-5 text-left">{question}</AccordionTrigger>
            <AccordionContent className="text-base leading-relaxed text-muted-foreground">
              {answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
