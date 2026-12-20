import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Middleware handles i18n locale routing only.
 * Auth protection is enforced at the page/layout level via auth.api.getSession(),
 * which avoids importing Node.js-only better-auth in Edge Runtime.
 */
export default createMiddleware(routing);

export const config = {
  matcher: [
    // Match all paths except static files, api routes, and Next.js internals
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|feed.xml|llms.txt|llms-full.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)",
  ],
};
