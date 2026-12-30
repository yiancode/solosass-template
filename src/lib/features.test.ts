import assert from "node:assert/strict";
import test from "node:test";
import { siteConfig } from "@/config/site.config";
import { filterDashboardNavItems, filterNotFoundLinks, isFeatureEnabled } from "./features";

test("siteConfig.features defaults keep all template features enabled", () => {
  assert.equal(siteConfig.features.aiChat, true);
  assert.equal(siteConfig.features.aiImage, true);
  assert.equal(siteConfig.features.mcp, true);
  assert.equal(isFeatureEnabled("aiChat"), true);
  assert.equal(isFeatureEnabled("aiImage"), true);
  assert.equal(isFeatureEnabled("mcp"), true);
});

test("filterDashboardNavItems removes disabled AI entries without touching other items", () => {
  const items = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/ai/chat", label: "AI Chat", feature: "aiChat" as const },
    { href: "/ai/image", label: "AI Image", feature: "aiImage" as const },
    { href: "/settings/billing", label: "Billing" },
  ];
  const filtered = filterDashboardNavItems(items, { aiChat: false, aiImage: false, mcp: true });
  assert.deepEqual(
    filtered.map((item) => item.href),
    ["/dashboard", "/settings/billing"]
  );
});

test("filterNotFoundLinks removes disabled AI Chat quick link", () => {
  const links = [
    { label: "Dashboard", href: "/dashboard" },
    { label: "AI Chat", href: "/ai/chat", feature: "aiChat" as const },
    { label: "Pricing", href: "/pricing" },
  ];
  const filtered = filterNotFoundLinks(links, { aiChat: false, aiImage: true, mcp: true });
  assert.deepEqual(
    filtered.map((link) => link.href),
    ["/dashboard", "/pricing"]
  );
});
