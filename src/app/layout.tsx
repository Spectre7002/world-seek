import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import ClickSound from "@/components/ClickSound";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { LanguageProvider } from "@/lib/language";

const mono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500"],
  variable: "--ff-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "World Seek",
  description: "Hide anywhere on Earth and race friends to pinpoint your spot on Street View.",
  icons: { icon: "/icon.svg" },
  manifest: "/manifest.webmanifest",
  applicationName: "World Seek",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "World Seek" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#141415",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={mono.variable}>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
        <ClickSound />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
