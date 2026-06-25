"use client";

import Script from "next/script";
import { useEffect } from "react";
import { siteConfig } from "@/config/site.config";
import { useSession } from "@/lib/auth/client";

/**
 * Injects analytics scripts (Plausible + PostHog) and handles
 * PostHog user identification when a session is present.
 */
export function AnalyticsProvider() {
  const posthogKey = siteConfig.analytics.posthog;
  const posthogHost = siteConfig.analytics.posthogHost;
  const plausibleDomain = siteConfig.analytics.plausible;
  const { data: session } = useSession();

  // Identify the logged-in user in PostHog
  useEffect(() => {
    if (!posthogKey) return;
    // biome-ignore lint/suspicious/noExplicitAny: PostHog is loaded via script tag
    const ph = (window as any).posthog;
    if (!ph) return;

    if (session?.user) {
      ph.identify(session.user.id, {
        email: session.user.email,
        name: session.user.name,
      });
    } else {
      // Reset when logged out
      ph.reset();
    }
  }, [session, posthogKey]);

  if (!posthogKey && !plausibleDomain) return null;

  return (
    <>
      {plausibleDomain && (
        <Script
          defer
          data-domain={plausibleDomain}
          src="https://plausible.io/js/script.js"
          strategy="afterInteractive"
        />
      )}
      {posthogKey && (
        <Script
          id="posthog-init"
          strategy="afterInteractive"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: PostHog requires inline script initialization
          dangerouslySetInnerHTML={{
            __html: `
!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+" (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys getNextSurveyStep onSessionId setPersonPropertiesForFlags".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init('${posthogKey}', {api_host: '${posthogHost}', person_profiles: 'identified_only'})
            `,
          }}
        />
      )}
    </>
  );
}
