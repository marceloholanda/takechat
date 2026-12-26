import Link from "next/link";
import { redirect } from "next/navigation";
import { requestLoginCode } from "@/app/login/actions";
import AuthShell from "@/components/auth-shell";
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
    <AuthShell
      title={t("Enter your code")}
      description={t("We sent a 6-digit code to {email}. It expires in 10 minutes.", { email })}
    >
      {params.error === "invalid" && (
        <p role="alert" className="mb-5 text-error">
          {t("That code is invalid or has expired. Request a new one below.")}
        </p>
      )}
      {params.notice === "cooldown" && (
        <p className="mb-5 text-warning">
          {t("A code was sent a moment ago. Wait a minute before asking for another.")}
        </p>
      )}

      <form method="post" action="/login/code/verify" className="space-y-5">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <div>
          <label htmlFor="code" className="bracket mb-2 block">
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
            className="code-field"
          />
        </div>
        <SubmitOnceButton className="btn btn-primary min-h-12 w-full">
          {t("Sign in")}
        </SubmitOnceButton>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6">
        <form action={requestLoginCode}>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button type="submit" className="min-h-11 text-accent hover:text-accent-hover">
            {t("Send a new code")}
          </button>
        </form>
        <Link href="/login" className="inline-flex min-h-11 items-center uppercase text-muted hover:text-accent">
          {t("Use a different email")}
        </Link>
      </div>
    </AuthShell>
  );
}
