import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/app";

/**
 * Paths that must never be indexed: authenticated workspace, auth flows and
 * JSON APIs. Everything else (the marketing site) is crawlable.
 */
const PRIVATE_PATHS = [
  "/api/",
  "/dashboard",
  "/studio",
  "/canvas",
  "/assets",
  "/billing",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];

/** Generative/answer engines we explicitly welcome (GEO). */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "cohere-ai",
  "meta-externalagent",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      ...AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: PRIVATE_PATHS,
      })),
    ],
    sitemap: `${APP_URL}/sitemap.xml`,
    host: APP_URL,
  };
}
