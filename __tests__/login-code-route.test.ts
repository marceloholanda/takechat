import { beforeEach, describe, expect, it, vi } from "vitest";

const consumeCode = vi.fn();

vi.mock("@/lib/auth", () => ({
  EMAIL_PROVIDER_ID: "cloudflare",
  loginCodes: { consumeCode: (...args: unknown[]) => consumeCode(...args) },
}));

const { POST } = await import("@/app/login/code/verify/route");

function formPost(fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  return new Request("https://takechat.test/login/code/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
}

describe("POST /login/code/verify", () => {
  beforeEach(() => {
    consumeCode.mockReset();
  });

  it("sends a valid code to Auth.js's callback with a 303 so the browser follows it", async () => {
    consumeCode.mockResolvedValue({
      ok: true,
      email: "marceloholcomercial@gmail.com",
      linkToken: "abc123",
    });

    const response = await POST(
      formPost({
        email: "marceloholcomercial@gmail.com",
        code: "482913",
        callbackUrl: "/dashboard",
      }),
    );

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location") ?? "", "https://takechat.test");
    expect(location.pathname).toBe("/api/auth/callback/cloudflare");
    expect(location.searchParams.get("token")).toBe("abc123");
    expect(location.searchParams.get("email")).toBe("marceloholcomercial@gmail.com");
    expect(location.searchParams.get("callbackUrl")).toBe("/dashboard");
    expect(consumeCode).toHaveBeenCalledWith("marceloholcomercial@gmail.com", "482913");
  });

  it("returns a wrong code to the form with an error and no session path", async () => {
    consumeCode.mockResolvedValue({ ok: false });

    const response = await POST(
      formPost({ email: "marceloholcomercial@gmail.com", code: "000000", callbackUrl: "/dashboard" }),
    );

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location") ?? "", "https://takechat.test");
    expect(location.pathname).toBe("/login/code");
    expect(location.searchParams.get("error")).toBe("invalid");
    expect(location.searchParams.get("email")).toBe("marceloholcomercial@gmail.com");
  });

  it("does not follow an external callback URL after sign-in", async () => {
    consumeCode.mockResolvedValue({ ok: true, email: "marceloholcomercial@gmail.com", linkToken: "t" });

    const response = await POST(
      formPost({
        email: "marceloholcomercial@gmail.com",
        code: "482913",
        callbackUrl: "https://evil.example/steal",
      }),
    );

    const location = new URL(response.headers.get("location") ?? "", "https://takechat.test");
    expect(location.searchParams.get("callbackUrl")).toBe("/dashboard");
  });
});
