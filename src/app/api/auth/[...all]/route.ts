import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { installOAuthProxyFetch } from "@/lib/auth/oauth-proxy";

// Route Google/GitHub OAuth token/userinfo/JWKS requests through OAUTH_PROXY_URL when set.
installOAuthProxyFetch();

const handlers = toNextJsHandler(auth);

export async function GET(request: Request) {
  installOAuthProxyFetch();
  return handlers.GET(request);
}

export async function POST(request: Request) {
  installOAuthProxyFetch();
  return handlers.POST(request);
}
