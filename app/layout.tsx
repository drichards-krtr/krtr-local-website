import "./globals.css";
import PublicInteractions from "@/components/public/PublicInteractions";
import Script from "next/script";
import type { ReactNode } from "react";
import { Montserrat } from "next/font/google";

const montserrat = Montserrat({ subsets: ["latin"] });

export default function RootLayout({ children }: { children: ReactNode }) {
  const analyticsEnabled = process.env.NEXT_PUBLIC_ANALYTICS_DISABLED !== "true";
  return (
    <html lang="en">
      <body className={montserrat.className}>
        {analyticsEnabled && <><Script
          src="https://www.googletagmanager.com/gtag/js?id=G-3VFXEP17CS"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-3VFXEP17CS');
          `}
        </Script>
        <PublicInteractions /></>}
        {children}
      </body>
    </html>
  );
}
