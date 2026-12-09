import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { sendResetPasswordEmail, sendVerificationEmail } from "@/lib/email";

export const auth = betterAuth({
  appName: "Higgs Studio",
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  emailAndPassword: {
    enabled: true,
    // Set to true in production once your sending domain is verified.
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    sendResetPassword: async ({ user, url }) => {
      await sendResetPasswordEmail(user.email, url);
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, url);
    },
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

  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
