import { siteConfig } from "@/config/site.config";

if (typeof window !== "undefined") {
  throw new Error("Auth configuration is server-only");
}

type Env = Record<string, string | undefined>;
const providers = ["github", "google", "linuxdo"] as const;

export function getEnabledOAuthProviders(env: Env = process.env) {
  return providers.filter((provider) => {
    const prefix = provider.toUpperCase();
    return (
      siteConfig.auth.enabledProviders.includes(provider) &&
      Boolean(env[`${prefix}_CLIENT_ID`] && env[`${prefix}_CLIENT_SECRET`])
    );
  });
}

export function isEmailVerificationEnabled(env: Env = process.env) {
  return Boolean(env.RESEND_API_KEY);
}
