import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
const request = vi.hoisted(() => ({ language: null as string | null }));
vi.mock("next/headers", () => ({
  cookies: async () => store,
  headers: async () => ({ get: () => request.language }),
}));

import { setLocale } from "../lib/i18n/actions";
import { getI18n } from "../lib/i18n/server";
import manifest from "../app/manifest";
import { LOCALE_COOKIE } from "../lib/i18n";

beforeEach(() => {
  vi.clearAllMocks();
  request.language = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("language preference", () => {
  it("renders a saved language on the server before hydration", async () => {
    store.get.mockReturnValue({ value: "zh-TW" });
    const { locale, t } = await getI18n();
    expect(store.get).toHaveBeenCalledWith(LOCALE_COOKIE);
    expect(locale).toBe("zh-TW");
    expect(t("Settings")).toBe("設定");
  });

  it("renders Brazilian Portuguese from the saved cookie", async () => {
    store.get.mockReturnValue({ value: "pt-BR" });
    const { locale, t } = await getI18n();
    expect(locale).toBe("pt-BR");
    expect(t("Settings")).toBe("Configurações");
  });

  it("renders Russian from the saved cookie", async () => {
    store.get.mockReturnValue({ value: "ru" });
    const { locale, t } = await getI18n();
    expect(locale).toBe("ru");
    expect(t("Settings")).toBe("Настройки");
  });

  it("falls back to English for an invalid cookie", async () => {
    store.get.mockReturnValue({ value: "unsupported" });
    expect((await getI18n()).locale).toBe("en");
  });

  it("follows the browser until a language is chosen", async () => {
    request.language = "fr-FR,pt-BR;q=0.9,en;q=0.8";
    store.get.mockReturnValue(undefined);
    expect((await getI18n()).locale).toBe("pt-BR");
    store.get.mockReturnValue({ value: "en" });
    expect((await getI18n()).locale).toBe("en");
  });

  it("names the app shortcuts in the browser's language", async () => {
    request.language = "pt-BR";
    const { shortcuts, icons, id, start_url } = await manifest();
    expect(shortcuts?.map(({ name }) => name)).toEqual([
      "Nova campanha",
      "Caixa de entrada",
      "Visão geral",
    ]);
    expect(icons?.some(({ purpose }) => purpose === "maskable")).toBe(true);
    expect(id).toBe(start_url);
  });

  it("persists only the language cookie, across routes and browser restarts", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await setLocale("zh-TW");
    expect(store.set).toHaveBeenCalledExactlyOnceWith(LOCALE_COOKIE, "zh-TW", {
      path: "/",
      maxAge: 31_536_000,
      sameSite: "lax",
      httpOnly: true,
      secure: true,
    });
  });

  it("allows switching back to English during local development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await setLocale("en");
    expect(store.set).toHaveBeenCalledWith(
      LOCALE_COOKIE,
      "en",
      expect.objectContaining({ secure: false }),
    );
  });

  it("rejects an unsupported locale without writing cookies", async () => {
    await expect(setLocale("en; path=/")).rejects.toThrow("Unsupported locale");
    expect(store.set).not.toHaveBeenCalled();
  });
});
