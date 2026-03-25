import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, genericOAuth } from "better-auth/plugins";
import { nanoid } from "nanoid";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
import { sendResetPasswordEmail, sendVerificationEmail, sendWelcomeEmail } from "@/mail";

export const auth = betterAuth({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET!,
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60, // 1 hour
    },
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
  },
  emailAndPassword: {
    enabled: siteConfig.auth.enabledProviders.includes("email"),
    requireEmailVerification: true,
    async sendResetPassword({ user, url }) {
      await sendResetPasswordEmail(user.email, user.name, url);
    },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, user.name, url);
    },
  },
  socialProviders: {
    ...(siteConfig.auth.enabledProviders.includes("github") && {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      },
    }),
    ...(siteConfig.auth.enabledProviders.includes("google") && {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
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
        after: async (user) => {
          await onCreateUser(user);
        },
      },
    },
  },
  plugins: [
    admin({
      bannedUserMessage:
        "Your account has been suspended. Contact support if you believe this is an error.",
    }),
    ...(siteConfig.auth.enabledProviders.includes("linuxdo")
      ? [
          genericOAuth({
            config: [
              {
                providerId: "linuxdo",
                clientId: process.env.LINUXDO_CLIENT_ID!,
                clientSecret: process.env.LINUXDO_CLIENT_SECRET!,
                authorizationUrl: "https://connect.linux.do/oauth2/authorize",
                tokenUrl: "https://connect.linux.do/oauth2/token",
                userInfoUrl: "https://connect.linux.do/api/user",
                scopes: ["read"],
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
});

/**
 * Called after a new user is created.
 * Grants registration credits.
 */
async function onCreateUser(user: { id: string; email: string; name: string }) {
  const credits = siteConfig.auth.newUserCredits;
  if (credits <= 0) return;

  try {
    const _now = new Date();
    const batchId = nanoid();
    const txId = nanoid();
    const accountId = nanoid();

    // Create credit account
    await db.insert(creditAccount).values({
      id: accountId,
      userId: user.id,
      balance: credits,
      lifetimeEarned: credits,
      lifetimeSpent: 0,
    });

    // Create credit batch (no expiry for registration gift)
    await db.insert(creditBatch).values({
      id: batchId,
      userId: user.id,
      originalAmount: credits,
      remaining: credits,
      source: "register_gift",
      expiresAt: null,
    });

    // Record transaction
    await db.insert(creditTransaction).values({
      id: txId,
      userId: user.id,
      type: "register_gift",
      amount: credits,
      balance: credits,
      batchId,
      description: "Welcome gift credits",
    });

    console.log(`[Credits] Granted ${credits} credits to new user ${user.id}`);

    // Send welcome email (non-fatal)
    await sendWelcomeEmail(user.email, user.name || "there", credits);
  } catch (error) {
    console.error("[Credits] Failed to grant registration credits:", error);
  }
}

export type Auth = typeof auth;
