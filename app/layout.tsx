import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import PwaSetup from "@/components/pwa-setup";
import { STARTUP_IMAGES } from "@/lib/pwa";
import "./globals.css";

const jetbrains = localFont({
  src: "../public/fonts/jetbrains-mono-latin-wght-normal.woff2",
  display: "swap",
  weight: "100 800",
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "TakeChat - Instagram comment replies",
  description:
    "Manage automatic private replies to comments on Instagram posts using Meta's official API.",
  keywords: [
    "instagram automation",
    "comment to DM",
    "instagram private replies",
    "social commerce",
    "manychat alternative",
  ],
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "TakeChat",
    statusBarStyle: "black-translucent",
    startupImage: STARTUP_IMAGES,
  },
  // Next.js writes only the standard name, and iOS ignores the launch images
  // without its own.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  // Installed on iOS the app owns the full screen, notch included; the safe
  // area insets below keep content clear of the system UI.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`h-full dark ${jetbrains.variable}`}>
      <body
        className="min-h-full bg-background text-foreground font-sans antialiased"
      >
        {children}
        <PwaSetup />
      </body>
    </html>
  );
}
