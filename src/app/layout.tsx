import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND, siteUrl } from "@/lib/brand";
import TapFeedback from "@/components/TapFeedback";
import ChainIntro from "@/components/ChainIntro";
import SoundEffects from "@/components/SoundEffects";
import ThemeEffects from "@/components/ThemeEffects";

const title = `${BRAND.name} - ${BRAND.tagline}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: `%s | ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    title,
    description: BRAND.description,
    url: "/",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `${BRAND.name}: ${BRAND.tagline}` }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: BRAND.description,
    images: ["/og.png"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0606",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* applies the saved look before the page paints, so there is no flash */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=JSON.parse(localStorage.getItem("autotube-theme")||"{}");if(t.theme==="christmas"){var e=document.documentElement;e.dataset.theme="christmas";e.dataset.snow=t.snow===false?"off":"on";e.dataset.calm=t.calm?"on":"off"}}catch(x){}',
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <TapFeedback />
        <ChainIntro />
        <SoundEffects />
        <ThemeEffects />
        {children}
      </body>
    </html>
  );
}
