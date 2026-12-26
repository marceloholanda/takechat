import Link from "next/link";
import { redirect } from "next/navigation";
import { requestLoginCode } from "@/app/login/actions";
import { SubmitOnceButton } from "@/components/submit-once-button";
import { getI18n } from "@/lib/i18n/server";
import { isPublicDemoHost } from "@/lib/env";

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t("Enter your code - TakeChat"),
    description: t("Enter the 6-digit code sent to your email."),
  };
}

export default async function LoginCodePage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    callbackUrl?: string;
    error?: string;
    notice?: string;
  }>;
}) {
  const { t } = await getI18n();
  if (await isPublicDemoHost()) redirect("/login");

  const params = await searchParams;
  const email = params.email?.trim().toLowerCase() ?? "";
  if (!email) redirect("/login");
  const callbackUrl = params.callbackUrl ?? "/dashboard";

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-semibold text-foreground">TakeChat</h1>
        </div>

        <div className="panel rounded p-8 shadow-black/40">
          <h2 className="text-lg font-semibold text-foreground">
            {t("Enter your code")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t("We sent a 6-digit code to {email}. It expires in 10 minutes.", { email })}
          </p>

          {params.error === "invalid" && (
            <p role="alert" className="mt-4 text-sm text-error">
              {t("That code is invalid or has expired. Request a new one below.")}
            </p>
          )}
          {params.notice === "cooldown" && (
            <p className="mt-4 text-sm text-muted">
              {t("A code was sent a moment ago. Wait a minute before asking for another.")}
            </p>
          )}

          <form method="post" action="/login/code/verify" className="mt-6 space-y-5">
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <div className="space-y-2">
              <label
                htmlFor="code"
                className="block text-sm font-medium text-foreground"
              >
                {t("6-digit code")}
              </label>
              <input
                id="code"
                name="code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                autoFocus
                autoComplete="one-time-code"
                placeholder="000000"
                className="w-full px-4 py-3 rounded bg-surface border border-border text-center text-lg tracking-[0.4em] text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none transition-colors"
              />
            </div>

            <SubmitOnceButton className="w-full inline-flex items-center justify-center gap-2 rounded bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-indigo-500/25 transition-all hover:shadow-indigo-500/30 disabled:opacity-60">
              {t("Sign in")}
            </SubmitOnceButton>
          </form>

          <form action={requestLoginCode} className="mt-5 text-center">
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <button type="submit" className="text-sm text-accent hover:underline">
              {t("Send a new code")}
            </button>
          </form>

          <p className="mt-6 text-center text-sm">
            <Link href="/login" className="text-accent hover:underline">
              {t("Use a different email")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
