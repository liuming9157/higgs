import type { Metadata } from "next";
import { Landing } from "@/components/marketing/landing";
import { APP_DESCRIPTION, APP_NAME, APP_URL } from "@/lib/app";
import { en } from "@/lib/i18n/dictionaries";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { url: APP_URL },
};

const HOME_STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${APP_URL}/#webpage`,
      url: APP_URL,
      name: `${APP_NAME} — AI image & video generation`,
      description: APP_DESCRIPTION,
      isPartOf: { "@id": `${APP_URL}/#website` },
      inLanguage: "en",
    },
    {
      "@type": "FAQPage",
      mainEntity: en.pricing.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(HOME_STRUCTURED_DATA).replace(/</g, "\\u003c"),
        }}
      />
      <Landing />
    </>
  );
}
