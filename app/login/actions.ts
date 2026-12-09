"use server";

import { redirect } from "next/navigation";
import { loginCodes } from "@/lib/auth";
import type { IssueCodeResult } from "@/lib/login-code";
import { safeCallbackUrl } from "@/lib/safe-callback-url";

export async function requestLoginCode(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const callbackUrl = safeCallbackUrl(formData.get("callbackUrl"));

  let outcome: IssueCodeResult | "failed";
  try {
    outcome = await loginCodes.issueCode(email);
  } catch (error) {
    console.error("Failed to send the sign-in code", error);
    outcome = "failed";
  }

  if (outcome === "denied") {
    redirect(`/login?${new URLSearchParams({ error: "denied", callbackUrl })}`);
  }
  if (outcome === "failed") {
    redirect(`/login?${new URLSearchParams({ error: "send", callbackUrl })}`);
  }

  const params = new URLSearchParams({
    email: email.trim().toLowerCase(),
    callbackUrl,
  });
  if (outcome === "cooldown") params.set("notice", "cooldown");
  redirect(`/login/code?${params}`);
}
