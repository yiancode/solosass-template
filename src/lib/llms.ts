import { getPublishedUseCases } from "@/config/pseo.config";
import { siteConfig } from "@/config/site.config";
import en from "@/i18n/locales/en.json";
import { routing } from "@/i18n/routing";
import { getPostsByLocale } from "./blog";
import { getDocsByLocale } from "./docs";
import { localizedUrl } from "./seo";

/** Machine-readable site summaries for AI assistants (https://llmstxt.org). */

const locale = routing.defaultLocale;
const zhLocale = "zh";

const link = (title: string, path: string, description: string) =>
  `- [${title}](${localizedUrl(path, locale)}): ${description}`;

function pricing(): string[] {
  return [
    ...siteConfig.plans.map((plan) =>
      plan.monthlyPrice === 0
        ? `- ${plan.name}: free, ${siteConfig.auth.newUserCredits} credits once at sign-up`
        : `- ${plan.name}: $${plan.monthlyPrice}/month or $${plan.yearlyPrice}/year, ${plan.credits} credits per month`
    ),
    ...siteConfig.creditPacks.map((pack) => `- ${pack.credits} credits: $${pack.price} one-time`),
  ];
}

const header = () => [`# ${siteConfig.name}`, "", `> ${siteConfig.description}`, ""];

export function buildLlmsTxt(): string {
  return [
    ...header(),
    en.landing.heroSubtitle,
    "",
    "## Docs",
    "",
    ...getDocsByLocale(locale).map((doc) =>
      link(doc.title, `/docs/${doc.slugAsParams}`, doc.description)
    ),
    "",
    "## Use cases",
    "",
    ...getPublishedUseCases().map((useCase) =>
      link(
        useCase.content[locale].title,
        `/use-cases/${useCase.slug}`,
        useCase.content[locale].description
      )
    ),
    "",
    "## Pricing",
    "",
    ...pricing(),
    "",
    "## 中文内容",
    "",
    `- [中文首页](${localizedUrl("", zhLocale)})`,
    `- [中文定价](${localizedUrl("/pricing", zhLocale)})`,
    ...getDocsByLocale(zhLocale).map(
      (doc) =>
        `- [${doc.title}](${localizedUrl(`/docs/${doc.slugAsParams}`, zhLocale)}): ${doc.description}`
    ),
    ...getPostsByLocale(zhLocale).map(
      (post) =>
        `- [${post.title}](${localizedUrl(`/blog/${post.slugAsParams}`, zhLocale)}): ${post.description}`
    ),
    "",
    "## Optional",
    "",
    `- [Full text](${siteConfig.url}/llms-full.txt): All documentation and articles in one file`,
    `- [Source code](${siteConfig.social.github}): GitHub repository`,
    ...getPostsByLocale(locale).map((post) =>
      link(post.title, `/blog/${post.slugAsParams}`, post.description)
    ),
    "",
  ].join("\n");
}

export function buildLlmsFullTxt(): string {
  const page = (title: string, path: string, body: string, pageLocale = locale) =>
    [`## ${title}`, "", `Source: ${localizedUrl(path, pageLocale)}`, "", body.trim(), ""].join(
      "\n"
    );

  return [
    ...header(),
    "## Features",
    "",
    ...siteConfig.landing.features.map(({ key }) => {
      const item = en.landing.features[key];
      return `- ${item.title}: ${item.description}`;
    }),
    "",
    "## Pricing",
    "",
    ...pricing(),
    "",
    "## FAQ",
    "",
    ...siteConfig.landing.faq.flatMap((key) => {
      const item = en.landing.faq[key];
      return [`### ${item.question}`, "", item.answer, ""];
    }),
    ...getDocsByLocale(locale).map((doc) => page(doc.title, `/docs/${doc.slugAsParams}`, doc.raw)),
    ...getPublishedUseCases().map((useCase) => {
      const content = useCase.content[locale];
      const body = [
        content.intro,
        "",
        ...content.benefits.map((item) => `- ${item.title}: ${item.description}`),
        "",
        ...content.faq.flatMap((item) => [`### ${item.question}`, "", item.answer, ""]),
      ].join("\n");
      return page(content.title, `/use-cases/${useCase.slug}`, body);
    }),
    ...getPostsByLocale(locale).map((post) =>
      page(post.title, `/blog/${post.slugAsParams}`, post.raw)
    ),
    "## 中文文档与文章",
    "",
    ...getDocsByLocale(zhLocale).map((doc) =>
      page(doc.title, `/docs/${doc.slugAsParams}`, doc.raw, zhLocale)
    ),
    ...getPostsByLocale(zhLocale).map((post) =>
      page(post.title, `/blog/${post.slugAsParams}`, post.raw, zhLocale)
    ),
  ].join("\n");
}

export function textResponse(body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
