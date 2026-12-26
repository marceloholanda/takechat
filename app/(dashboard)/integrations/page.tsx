"use client";

import { useEffect, useState } from "react";
import { Leader, PageHead } from "@/components/nucleo/ui";
import { useI18n } from "@/lib/i18n/provider";

type Key = { id: string; name: string; expiresAt: string; revokedAt: string | null };

export default function IntegrationsPage() {
  const { t, locale } = useI18n();
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState("");
  const [days, setDays] = useState(30);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/integrations/keys");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setKeys(data.keys);
  }

  useEffect(() => { void Promise.resolve().then(load).catch(e => setNotice(e.message)); }, []);

  async function create() {
    if (!window.confirm(t("Create a read-only workspace key for {days} days? Anyone with this key can read your campaigns.", { days }))) return;
    setBusy(true); setToken(""); setNotice("");
    try {
      const response = await fetch("/api/integrations/keys", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, days, scopes: ["campaigns:read"] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setToken(data.token);
      await load();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function revoke(key: Key) {
    if (!window.confirm(t("Revoke this key? Connected clients will lose access immediately."))) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/integrations/keys?id=${encodeURIComponent(key.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error);
      setToken("");
      await load();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  const section = "grid gap-5 border-t border-border pt-5 lg:grid-cols-[260px_minmax(0,720px)] lg:gap-10";

  return (
    <div className="space-y-9">
      <PageHead
        title={t("API & MCP")}
        description={t("Workspace-scoped, read-only keys. No key can modify campaigns or send messages. Only admins and owners can manage keys.")}
      />
      {notice && <p role="status" className="border border-warning/50 bg-surface p-4 text-warning">{notice}</p>}

      <section className={section}>
        <h2 className="bracket">{t("Create key for {days} days", { days })}</h2>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <label className="block space-y-2">
              <span className="block text-xs uppercase text-muted">{t("Key name")}</span>
              <input maxLength={100} disabled={busy} className="field" value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label className="block space-y-2">
              <span className="block text-xs uppercase text-muted">{t("Key lifetime")}</span>
              <select disabled={busy} value={days} onChange={e => setDays(Number(e.target.value))} className="field">
                {[30, 60, 90].map(value => <option key={value} value={value}>{t("{days} days", { days: value })}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs text-muted">{t("Applies only to new keys. Existing expiration dates do not change.")}</p>
          <button type="button" disabled={busy || !name.trim()} onClick={create} className="btn btn-primary">{t("Create key for {days} days", { days })}</button>
          {token && (
            <div role="status" className="space-y-3 border border-accent/60 bg-surface p-4">
              <p>{t("Shown once. Store securely; never put keys in URLs, screenshots or GitHub.")}</p>
              <input aria-label={t("New service key")} type="password" readOnly value={token} className="field" />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(token).catch(() => setNotice(t("Could not copy key. Use a secure HTTPS connection.")))}>{t("Copy")}</button>
                <button type="button" className="btn" onClick={() => setToken("")}>{t("Hide key")}</button>
              </div>
            </div>
          )}
        </div>
      </section>

      {keys.length > 0 && (
        <section className={section}>
          <h2 className="bracket">{t("API & MCP")}</h2>
          <ul>
            {keys.map(key => (
              <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4 first:pt-0">
                <div className="min-w-0">
                  <p className="truncate text-white">{key.name}</p>
                  <p className="text-xs text-muted">campaigns:read · {t("Expires: {date}", { date: new Date(key.expiresAt).toLocaleDateString(locale) })}</p>
                </div>
                {key.revokedAt
                  ? <span className="uppercase text-muted">{t("Revoked")}</span>
                  : <button type="button" disabled={busy} onClick={() => revoke(key)} className="btn btn-danger">{t("Revoke key")}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={section}>
        <h2 className="bracket">{t("Connection")}</h2>
        <div className="space-y-3 text-muted">
          <dl className="space-y-1 text-foreground">
            <Leader label="MCP" value={<code>/api/mcp</code>} />
            <Leader label="REST" value={<code>/api/v1/campaigns</code>} />
          </dl>
          <p>{t("Streamable HTTP with an Authorization: Bearer header. This server does not provide OAuth; use a client that supports custom headers.")}</p>
          <p>{t("Campaign lists are limited to 100. Use get_campaign for complete settings and destination links; clicks are raw requests, not unique recipients.")}</p>
        </div>
      </section>
    </div>
  );
}
