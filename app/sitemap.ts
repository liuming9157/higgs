import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { APP_URL } from "@/lib/app";

/**
 * Public, indexable routes only. Generated at build time and cached for a long
 * time; regenerate on deploy when routes change.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("max");

  const lastModified = new Date();

  return [
    {
      url: `${APP_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${APP_URL}/pricing`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}
