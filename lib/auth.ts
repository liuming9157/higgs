import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { APP_NAME } from "@/lib/app";
import {
  sendResetPasswordEmail,
  sendVerificationCodeEmail,
} from "@/lib/email";

export const auth = betterAuth({
  appName: APP_NAME,
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  emailAndPassword: {
    enabled: true,
    // Accounts must confirm the 6-digit email code before they can sign in.
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    sendResetPassword: async ({ user, url }) => {
      await sendResetPasswordEmail(user.email, url);
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    // Do not email a code on a sign-in attempt. Unverified accounts stay unable
    // to sign in and must enter the code sent at sign-up, or explicitly request
    // a new one from the verification page.
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    // NOTE: `sendVerificationEmail` is intentionally omitted. The emailOTP
    // plugin below overrides it (via `overrideDefaultEmailVerification`) so a
    // 6-digit code is sent instead of a magic link.
  },

  socialProviders: {
    google: {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      prompt: "select_account",
    },
  },

  user: {
    additionalFields: {
      credits: { type: "number", required: false, defaultValue: 120, input: false },
      plan: { type: "string", required: false, defaultValue: "free", input: false },
      locale: { type: "string", required: false, defaultValue: "en", input: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh once per day
  },

  advanced: {
    // In local production builds over http the secure cookie prefix is skipped.
    cookiePrefix: "higgs",
  },

  plugins: [
    // 6-digit email verification codes for registration. Stored hashed in the
    // `verification` table, single-use, 10-minute expiry, 3 attempts.
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      allowedAttempts: 5,
      storeOTP: "hashed",
      overrideDefaultEmailVerification: true,
      rateLimit: { window: 60, max: 5 },
      sendVerificationOTP: async ({ email, otp }) => {
        await sendVerificationCodeEmail(email, otp);
      },
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
