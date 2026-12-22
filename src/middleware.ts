import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Middleware handles i18n locale routing only.
 * Auth protection is enforced at the page/layout level via auth.api.getSession(),
 * which avoids importing Node.js-only better-auth in Edge Runtime.
 */
const intlMiddleware = createMiddleware(routing);

export default async function middleware(request: NextRequest) {
  const response = await intlMiddleware(request);
  const link = response.headers.get("link");
  if (link) {
    response.headers.set("link", link.replace(/<(https?:\/\/[^/<>]+)\/(>;)/g, "<$1$2"));
  }
  return response;
}

export const config = {
  matcher: [
    // Match all paths except static files, api routes, and Next.js internals
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|feed.xml|llms.txt|llms-full.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)",
  ],
};
