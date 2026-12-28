"use client";

import type { OverviewResponse } from "@/app/api/instagram/overview/route";
import { useI18n } from "@/lib/i18n/provider";
import { useState, type FormEvent } from "react";

const ANALYTICS_URL = "https://x.com/i/account_analytics";

/**
 * Brings the person's X numbers in. X has no free API, but lets people download
 * their own analytics, so the files are chosen here by hand.
 */
export default function XImport({
  profiles,
  onImported,
}: {
  profiles: NonNullable<OverviewResponse["x"]>;
  onImported: () => void;
}) {
  const { t, label, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [first] = profiles;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/x/import", { method: "POST", body: new FormData(form) });
      const result = await response.json();
      if (!result.success) throw new Error(result.error);
      setMessage({
        ok: true,
        text: t("X imported: {count} posts from @{handle}.", {
          count: result.data.posts,
          handle: result.data.handle,
        }),
      });
      setOpen(false);
      onImported();
    } catch (error) {
      setMessage({
        ok: false,
        text: label(error instanceof Error && error.message ? error.message : "Import failed. Try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-w-0 text-muted">
          {first
            ? t("X numbers up to {date}. They change only when you import again.", {
                date: new Date(first.importedAt).toLocaleDateString(locale, {
                  day: "numeric",
                  month: "long",
                }),
              })
            : t("Your X profile can show up here together with Instagram.")}
        </p>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="btn">
          {open ? t("Close") : first ? t("Update X") : t("Import from X")}
        </button>
      </div>
      {message && (
        <p role="status" className={`mt-3 ${message.ok ? "text-success" : "text-error"}`}>
          {message.text}
        </p>
      )}
      {open && (
        <form onSubmit={send} className="mt-5 grid gap-6 lg:grid-cols-2 lg:gap-14">
          <div>
            <ol className="list-inside list-decimal space-y-2 marker:text-accent">
              <li>
                {t("On a computer, open your X analytics:")}{" "}
                <a
                  href={ANALYTICS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="raw text-accent hover:text-accent-hover [overflow-wrap:anywhere]"
                >
                  x.com/i/account_analytics
                </a>
              </li>
              <li>{t("In Overview, choose 1 year and press the download button.")}</li>
              <li>{t("In Content, choose 3 months and download that file too.")}</li>
              <li>{t("Choose both files here.")}</li>
            </ol>
            <p className="mt-3 text-xs text-muted">
              {t("X shows this page to Premium accounts. Replies to other people are left out.")}
            </p>
          </div>
          <div className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-xs uppercase text-muted">{t("Files from X (CSV)")}</span>
              <input
                type="file"
                name="files"
                accept=".csv,text/csv"
                multiple
                required
                className="field file:mr-3 file:text-accent"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-xs uppercase text-muted">{t("Followers on X today")}</span>
              <input
                type="text"
                name="followers"
                inputMode="numeric"
                required={!first}
                defaultValue={first?.followers ?? ""}
                className="field"
              />
            </label>
            <button type="submit" disabled={busy} aria-busy={busy} className="btn btn-primary w-full sm:w-auto">
              {busy ? t("Importing...") : t("Import")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
