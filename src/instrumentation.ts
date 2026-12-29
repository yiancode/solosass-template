export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installOAuthProxyFetch } = await import("@/lib/auth/oauth-proxy");
    installOAuthProxyFetch();
  }
}
