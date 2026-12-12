import type { Metadata } from "next";
import type { ReactNode } from "react";
import { APP_NAME, APP_URL } from "@/lib/app";

const description = `Simple, credit-based pricing for ${APP_NAME}: pay as you go with credit packs or subscribe for monthly credits. Images from 6 credits, video from 18 credits, cancel anytime.`;

export const metadata: Metadata = {
  title: "Pricing",
  description,
  alternates: { canonical: "/pricing" },
  openGraph: {
    type: "website",
    url: `${APP_URL}/pricing`,
    title: `Pricing · ${APP_NAME}`,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: `Pricing · ${APP_NAME}`,
    description,
  },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
