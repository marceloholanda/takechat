import { requestLoginCode } from "@/app/login/actions";
import { getI18n } from "@/lib/i18n/server";
import { getCampaignTemplate } from "@/lib/templates/campaign-templates";
import AuthShell from "@/components/auth-shell";
import { DemoNotice } from "@/components/demo-notice";
import { isPublicDemoHost } from "@/lib/env";

const GITHUB_URL = "https://github.com/marceloholanda/takechat";
const SETUP_DOCS_URL = `${GITHUB_URL}/blob/main/docs/takechat-deploy-cloudflare.md`;

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t("Login - TakeChat"),
    description: t("Sign in to manage Instagram comment-to-DM campaigns."),
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    callbackUrl?: string;
    template?: string;
  }>;
}) {
  const { t } = await getI18n();
  if (await isPublicDemoHost()) {
    return (
      <AuthShell
        title={t("Sign-in is off on this demo")}
        description={t("This is the public demo — it doesn’t create real accounts or send DMs. To use TakeChat for real, clone it and run your own instance with your own Meta app and domain.")}
      >
        <a
          href={SETUP_DOCS_URL}
          target="_blank"
          rel="noreferrer"
          className="btn btn-primary w-full"
        >
          {t("Clone it yourself")} <span aria-hidden="true">-&gt;</span>
        </a>
      </AuthShell>
    );
  }

  const params = await searchParams;
  const selectedTemplate = getCampaignTemplate(params.template);
  const templateCallbackUrl = selectedTemplate
    ? `/campaigns/new?template=${selectedTemplate.slug}`
    : null;
  const callbackUrl = params.callbackUrl ?? templateCallbackUrl ?? "/dashboard";

  const errorMessage =
    params.error === "denied"
      ? t("We could not send a code to this address.")
      : params.error === "send"
        ? t("We could not send the code. Try again in a moment.")
        : params.error
          ? t("We could not complete sign-in. Request a new code.")
          : null;

  return (
    <AuthShell
      title={t("Sign in")}
      description={
        selectedTemplate
          ? t("Sign in to use the {name} template.", { name: selectedTemplate.title })
          : t("Sign in by email, then connect your Instagram professional account.")
      }
    >
      <DemoNotice variant="panel" />

      {errorMessage && (
        <p role="alert" className="mb-5 text-error">
          {errorMessage}
        </p>
      )}

      <form action={requestLoginCode} className="space-y-5">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <div>
          <label htmlFor="email" className="bracket mb-2 block">
            {t("Work email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            className="field min-h-12"
          />
        </div>
        <button type="submit" className="btn btn-primary min-h-12 w-full">
          {t("Email me a login code")}
        </button>
      </form>
    </AuthShell>
  );
}
