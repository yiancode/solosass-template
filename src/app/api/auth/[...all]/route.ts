import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { installOAuthProxyFetch } from "@/lib/auth/oauth-proxy";

installOAuthProxyFetch();

export const { GET, POST } = toNextJsHandler(auth);
