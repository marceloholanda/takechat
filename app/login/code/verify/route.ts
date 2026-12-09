import { EMAIL_PROVIDER_ID, loginCodes } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/safe-callback-url";

/**
 * A plain form POST rather than a server action. The success redirect goes to
 * Auth.js's callback, which sets the session cookie, so it has to be a full
 * browser navigation. A 303 turns the POST into a GET on the target.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const code = String(form.get("code") ?? "");
  const callbackUrl = safeCallbackUrl(form.get("callbackUrl"));

  const result = await loginCodes.consumeCode(email, code);
  if (!result.ok) {
    return seeOther(
      `/login/code?${new URLSearchParams({
        email: email.trim().toLowerCase(),
        callbackUrl,
        error: "invalid",
      })}`,
    );
  }

  // Auth.js consumes this single-use token to create the session. Nothing it
  // accepts here was emailed, so a guessed code cannot reach this callback.
  return seeOther(
    `/api/auth/callback/${EMAIL_PROVIDER_ID}?${new URLSearchParams({
      token: result.linkToken,
      email: result.email,
      callbackUrl,
    })}`,
  );
}

function seeOther(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } });
}
