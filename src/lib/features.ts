import { siteConfig } from "@/config/site.config";

export type FeatureKey = keyof typeof siteConfig.features;
export type FeatureFlags = Record<FeatureKey, boolean>;

export function isFeatureEnabled(
  feature: FeatureKey,
  flags: FeatureFlags = siteConfig.features
): boolean {
  return flags[feature];
}

export function filterDashboardNavItems<T extends { feature?: FeatureKey }>(
  items: readonly T[],
  flags: FeatureFlags = siteConfig.features
): T[] {
  return items.filter((item) => !item.feature || flags[item.feature]);
}

export function filterNotFoundLinks<T extends { feature?: FeatureKey }>(
  links: readonly T[],
  flags: FeatureFlags = siteConfig.features
): T[] {
  return links.filter((link) => !link.feature || flags[link.feature]);
}
