import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n/provider";
import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE, APP_URL } from "@/lib/app";

const KEYWORDS = [
  "AI video generator",
  "AI image generator",
  "text to video",
  "text to image",
  "image to video",
  "cinematic AI video",
  "AI canvas",
  "generative AI studio",
  "SeeDance",
  "Seedream",
  "Magi-2",
  "Minimax H3",
  "NanoBanana",
  "GPT Image",
  "Agnes AI",
  "HappyWan",
  "DashScope",
  "AI 视频生成",
  "AI 图片生成",
  "文生视频",
  "文生图",
  "通义万相",
];

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  applicationName: APP_NAME,
  title: {
    default: `${APP_NAME} — ${APP_TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  keywords: KEYWORDS,
  authors: [{ name: APP_NAME, url: APP_URL }],
  creator: APP_NAME,
  publisher: APP_NAME,
  category: "technology",
  classification: "AI image and video generation",
  referrer: "origin-when-cross-origin",
  formatDetection: { email: false, address: false, telephone: false },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME} — ${APP_TAGLINE}`,
    description: APP_DESCRIPTION,
    url: APP_URL,
    locale: "en_US",
    alternateLocale: ["zh_CN"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — ${APP_TAGLINE}`,
    description: APP_DESCRIPTION,
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/favicon.ico" }],
    shortcut: "/favicon.ico",
    apple: "/favicon.ico",
  },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#08080c",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

/**
 * Site-wide structured data (JSON-LD). Helps search engines and generative
 * answer engines understand the product, the publisher and the offer.
 */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${APP_URL}/#organization`,
      name: APP_NAME,
      url: APP_URL,
      logo: `${APP_URL}/favicon.ico`,
      description: APP_DESCRIPTION,
    },
    {
      "@type": "WebSite",
      "@id": `${APP_URL}/#website`,
      url: APP_URL,
      name: APP_NAME,
      description: APP_DESCRIPTION,
      publisher: { "@id": `${APP_URL}/#organization` },
      inLanguage: ["en", "zh-CN"],
    },
    {
      "@type": "SoftwareApplication",
      name: APP_NAME,
      applicationCategory: "MultimediaApplication",
      applicationSubCategory: "AI image & video generation",
      operatingSystem: "Web",
      url: APP_URL,
      description: APP_DESCRIPTION,
      offers: {
        "@type": "Offer",
        price: "9.00",
        priceCurrency: "USD",
        description: "Credit packs and monthly plans; a free tier with starter credits is available.",
      },
      featureList: [
        "Text-to-video and image-to-video generation",
        "Text-to-image generation",
        "Multiple frontier AI models in one workspace",
        "Infinite canvas for visual composition",
        "Reusable asset library",
      ],
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-[#08080c] text-zinc-100 antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c"),
          }}
        />
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
