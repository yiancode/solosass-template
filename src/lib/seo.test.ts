import assert from "node:assert/strict";
import test from "node:test";
import { useCases } from "@/config/pseo.config";
import { siteConfig } from "@/config/site.config";
import { routing } from "@/i18n/routing";
import { localizedAlternates, localizedUrl, serializeJsonLd } from "./seo";

test("the default locale has no URL prefix", () => {
  assert.equal(localizedUrl("/docs", "en"), `${siteConfig.url}/docs`);
  assert.equal(localizedUrl("/docs", "zh"), `${siteConfig.url}/zh/docs`);
  const { canonical, languages } = localizedAlternates("/docs", "zh");
  assert.equal(canonical, languages.zh);
  assert.equal(languages["x-default"], languages.en);
});

test("JSON-LD cannot break out of its script element", () => {
  const data = { name: "</script><script>alert(1)</script>" };
  const json = serializeJsonLd(data);
  assert.equal(json.includes("<"), false);
  assert.deepEqual(JSON.parse(json), data);
});

test("use cases are unique and complete in every locale", () => {
  const slugs = useCases.map((useCase) => useCase.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const useCase of useCases) {
    assert.match(useCase.slug, /^[a-z0-9-]+$/);
    for (const locale of routing.locales) {
      const content = useCase.content[locale];
      assert.ok(content.title && content.description && content.intro);
      assert.ok(content.benefits.length > 0 && content.steps.length > 0 && content.faq.length > 0);
    }
  }
});
