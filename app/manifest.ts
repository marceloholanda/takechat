import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { createI18n, localeFromLanguages } from "@/lib/i18n";

// Lets TakeChat be installed to the home screen: on iOS via Share -> "Add to
// Home Screen", on Android through the install prompt. It then opens standalone,
// without browser chrome, which makes checking campaigns from a phone practical.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // Browsers ask for this file without cookies, so the saved language is not here.
  const { t } = createI18n(localeFromLanguages((await headers()).get("accept-language")));
  const shortcut = (name: string, url: string) => ({
    name,
    url,
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  });
  return {
    id: "/overview",
    name: "TakeChat",
    short_name: "TakeChat",
    description: t("Instagram comment automation"),
    start_url: "/overview",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      shortcut(t("New Campaign"), "/campaigns/new"),
      shortcut(t("Inbox"), "/inbox"),
      shortcut(t("Overview"), "/overview"),
    ],
  };
}
