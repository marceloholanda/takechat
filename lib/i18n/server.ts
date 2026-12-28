import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createI18n, isLocale, LOCALE_COOKIE, localeFromLanguages } from "./index";

export const getI18n = cache(async () => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return createI18n(saved);
  // Nothing chosen yet, as on the first start of the installed app, which does
  // not share cookies with the browser.
  return createI18n(localeFromLanguages((await headers()).get("accept-language")));
});
