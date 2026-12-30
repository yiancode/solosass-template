import { type BetterAuthOptions, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, genericOAuth } from "better-auth/plugins";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { attributeSignup, rewardReferral } from "@/lib/growth/referrals";
import { sendResetPasswordEmail, sendVerificationEmail, sendWelcomeEmail } from "@/mail";
import { prepareAccountDeletion } from "./delete-account";

function requiredEnv(name: string) {
  const value = process.env[name];
  if (value) return value;
  // `next build` loads this module too, and images should be built without secrets
  const isBuild = process.env.NEXT_PHASE === "phase-production-build";
  if (isBuild || process.env.NODE_ENV !== "production") return `missing-${name}`;
  throw new Error(`${name} is required`);
}

export const authOptions = {
  baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  secret: requiredEnv("BETTER_AUTH_SECRET"),
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  session: {
    cookieCache: {
      // Authorization must reflect session revocation and role changes on the next request.
      enabled: false,
    },
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
  },
  emailAndPassword: {
    enabled: siteConfig.auth.enabledProviders.includes("email"),
    // Enforce email verification whenever Resend is configured; allow instant login in mail-free local/demo setups.
    requireEmailVerification: Boolean(process.env.RESEND_API_KEY),
    async sendResetPassword({ user, url }) {
      await sendResetPasswordEmail(user.email, user.name, url);
    },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, user.name, url);
    },
    afterEmailVerification: async (user) => {
      await runReferralHook(() => rewardReferral(user.id));
    },
  },
  socialProviders: {
    ...(siteConfig.auth.enabledProviders.includes("github") &&
      process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET && {
        github: {
          clientId: process.env.GITHUB_CLIENT_ID,
          clientSecret: process.env.GITHUB_CLIENT_SECRET,
        },
      }),
    ...(siteConfig.auth.enabledProviders.includes("google") &&
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET && {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }),
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github", "linuxdo"],
    },
  },
  user: {
    deleteUser: {
      // Settings asks the user to type their email. Without a password, Better Auth also
      // requires a session younger than `session.freshAge` (1 day by default).
      enabled: true,
      beforeDelete: async (user) => {
        await prepareAccountDeletion(user.id);
      },
      afterDelete: async (user, request) => {
        recordAuditEvent({
          action: "auth.user_deleted",
          actorId: user.id,
          targetType: "user",
          targetId: user.id,
          headers: request?.headers,
        });
      },
    },
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false,
      },
      banned: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      banReason: {
        type: "string",
        required: false,
        input: false,
      },
      stripeCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      creemCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      polarCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      dodoCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      linuxdoId: {
        type: "string",
        required: false,
        input: false,
      },
      linuxdoTrustLevel: {
        type: "number",
        required: false,
        input: false,
      },
      wechatOpenid: {
        type: "string",
        required: false,
        input: false,
      },
      wechatUnionid: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          recordAuditEvent({
            action: "auth.user_created",
            actorId: user.id,
            targetType: "user",
            targetId: user.id,
            headers: context?.headers,
          });
          await grantRegistrationCredits(user);
          await runReferralHook(async () => {
            await attributeSignup(user.id, context?.headers?.get("cookie"));
            // OAuth providers vouch for the address, so there is no verification step to wait for.
            if (user.emailVerified) await rewardReferral(user.id);
          });
        },
      },
    },
    session: {
      create: {
        after: async (session, context) => {
          recordAuditEvent({
            action: "auth.session_created",
            actorId: session.userId,
            targetType: "session",
            targetId: session.id,
            headers: context?.headers,
          });
        },
      },
    },
  },
  plugins: [
    admin({
      bannedUserMessage:
        "Your account has been suspended. Contact support if you believe this is an error.",
    }),
    ...(siteConfig.auth.enabledProviders.includes("linuxdo") &&
    process.env.LINUXDO_CLIENT_ID &&
    process.env.LINUXDO_CLIENT_SECRET
      ? [
          genericOAuth({
            config: [
              {
                providerId: "linuxdo",
                clientId: process.env.LINUXDO_CLIENT_ID,
                clientSecret: process.env.LINUXDO_CLIENT_SECRET,
                authorizationUrl: "https://connect.linux.do/oauth2/authorize",
                tokenUrl: "https://connect.linux.do/oauth2/token",
                userInfoUrl: "https://connect.linux.do/api/user",
                scopes: ["read"],
                pkce: false,
                mapProfileToUser: (profile: Record<string, unknown>) => ({
                  name: (profile.name as string) || (profile.username as string),
                  email:
                    (profile.email as string) ||
                    `${profile.username as string}@linuxdo.placeholder`,
                  linuxdoId: String(profile.id),
                  linuxdoTrustLevel: profile.trust_level as number,
                }),
              },
            ],
          }),
        ]
      : []),
  ],
  onAPIError: {
    onError: (error) => {
      console.error("[Auth Error]", error);
    },
  },
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);

/** Referral bookkeeping must never block a signup. */
async function runReferralHook(task: () => Promise<void>) {
  try {
    await task();
  } catch (error) {
    console.error("[Referrals] Hook failed:", error);
  }
}

/**
 * Called after a new user is created.
 * Grants registration credits.
 */
export async function grantRegistrationCredits(user: {
  id: string;
  email: string;
  name: string | null;
}) {
  const credits = siteConfig.auth.newUserCredits;
  if (credits <= 0) return;

  try {
    const granted = await addCredits(user.id, credits, "register_gift", "Welcome gift credits", {
      referenceId: `register:${user.id}`,
    });
    if (!granted) return;

    console.log(`[Credits] Granted ${credits} credits to new user ${user.id}`);

    // Send welcome email (non-fatal)
    await sendWelcomeEmail(user.email, user.name || "there", credits);
  } catch (error) {
    console.error("[Credits] Failed to grant registration credits:", error);
  }
}

export type Auth = typeof auth;
