import {
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Fingerprint,
  KeyRound,
  Layers3,
  Terminal,
  UserRound,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CloneCommand } from "@/components/landing/clone-command";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

const diagrams = {
  auth: (
    <>
      <rect x="28" y="13" width="64" height="54" rx="8" />
      <Fingerprint x={44} y={23} size={32} />
      <circle cx="91" cy="59" r="13" />
      <path d="m85 59 4 4 8-9" />
    </>
  ),
  payments: (
    <>
      <rect x="36" y="12" width="69" height="43" rx="7" transform="rotate(12 70 33)" />
      <path d="m39 16 65 14" />
      <g transform="rotate(-7 47 45)">
        <rect x="14" y="24" width="70" height="45" rx="7" />
        <CreditCard x="22" y="34" size="16" />
        <path d="M24 60H47M54 60H64" />
      </g>
    </>
  ),
  models: (
    <>
      <path d="M5 40H115M60 5V75" strokeDasharray="3 4" />
      <circle cx="60" cy="40" r="30" />
      <Layers3 x={43} y={23} size={34} />
      <circle cx="90" cy="40" r="4" />
    </>
  ),
  credits: (
    <>
      <path d="M15 63H105" />
      <rect x="23" y="39" width="13" height="24" rx="2" />
      <rect x="42" y="26" width="13" height="37" rx="2" />
      <rect x="61" y="34" width="13" height="29" rx="2" />
      <rect x="80" y="12" width="13" height="51" rx="2" />
      <path d="M17 21h85" strokeDasharray="3 4" />
    </>
  ),
  mcp: (
    <>
      <rect x="19" y="12" width="82" height="56" rx="7" />
      <path d="M19 26H101M28 19H30M36 19H38" />
      <Terminal x={28} y={34} size={24} />
      <circle cx="91" cy="54" r="16" />
      <KeyRound x={83} y={46} size={16} />
    </>
  ),
  teams: (
    <>
      {[29, 91, 60].map((x) => (
        <g key={x}>
          <circle cx={x} cy="41" r={x === 60 ? 24 : 18} />
          <UserRound x={x - 10} y={31} size={20} />
        </g>
      ))}
    </>
  ),
};

export async function Features() {
  const t = await getTranslations("landing");
  return (
    <section id="features" className="site-width kit" aria-labelledby="features-heading">
      <div className="kit-header">
        <div>
          <h2 id="features-heading">{t("featuresTitle")}</h2>
          <p className="mt-4 text-muted-foreground">{t("featuresSubtitle")}</p>
        </div>
        <Link href="/docs" className="kit-link">
          {t("docs")}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="kit-features">
        {siteConfig.landing.features.map(({ key, href }) => (
          <Link key={key} href={href}>
            <div className="kit-diagram">
              <svg
                aria-hidden="true"
                width="132"
                height="88"
                viewBox="0 0 120 80"
                stroke="currentColor"
                fill="none"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {diagrams[key as keyof typeof diagrams]}
              </svg>
            </div>
            <h3>
              {t(`features.${key}.title`)}
              <ArrowUpRight size={18} aria-hidden="true" />
            </h3>
            <p>{t(`features.${key}.description`)}</p>
          </Link>
        ))}
      </div>
      <div className="source-strip">
        <div>
          <h3 className="text-lg font-semibold">{t("deployTitle")}</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">{t("deployDesc")}</p>
        </div>
        <CloneCommand />
        <Link
          href="/docs/getting-started"
          className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
        >
          {t("quickstart")}
          <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}
