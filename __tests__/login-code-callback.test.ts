import { Auth, type AuthConfig } from "@auth/core";
import { describe, expect, it } from "vitest";
import { createLoginCodeService, type VerificationTokenRow } from "@/lib/login-code";

/*
 * End-to-end check against Auth.js itself: the code exchange must produce a
 * database session through Auth.js's callback, and a guessed code sent straight
 * to that callback must not.
 */

const SECRET = "callback-test-secret-with-enough-entropy";
const OWNER = "marceloholcomercial@gmail.com";
const ORIGIN = "https://takechat.test";

function memoryAdapter() {
  const users = new Map<string, { id: string; email: string; emailVerified: Date | null }>();
  const sessions = new Map<string, { sessionToken: string; userId: string; expires: Date }>();
  const verification: VerificationTokenRow[] = [];

  return {
    users,
    sessions,
    verification,
    adapter: {
      async createUser(user: { email: string; emailVerified: Date | null }) {
        const created = { id: crypto.randomUUID(), ...user };
        users.set(created.id, created);
        return created;
      },
      async getUser(id: string) {
        return users.get(id) ?? null;
      },
      async getUserByEmail(email: string) {
        return [...users.values()].find((user) => user.email === email) ?? null;
      },
      async getUserByAccount() {
        return null;
      },
      async updateUser(user: { id: string } & Partial<{ email: string; emailVerified: Date | null }>) {
        const updated = { ...users.get(user.id)!, ...user };
        users.set(user.id, updated);
        return updated;
      },
      async linkAccount() {
        return undefined;
      },
      async createSession(session: { sessionToken: string; userId: string; expires: Date }) {
        sessions.set(session.sessionToken, session);
        return session;
      },
      async getSessionAndUser(sessionToken: string) {
        const session = sessions.get(sessionToken);
        const user = session ? users.get(session.userId) : undefined;
        return session && user ? { session, user } : null;
      },
      async updateSession(session: { sessionToken: string } & Record<string, unknown>) {
        const existing = sessions.get(session.sessionToken);
        if (!existing) return null;
        const updated = { ...existing, ...session };
        sessions.set(session.sessionToken, updated as typeof existing);
        return updated as typeof existing;
      },
      async deleteSession(sessionToken: string) {
        sessions.delete(sessionToken);
      },
      async createVerificationToken(row: VerificationTokenRow) {
        verification.push({ ...row });
        return row;
      },
      async useVerificationToken({ identifier, token }: { identifier: string; token: string }) {
        const index = verification.findIndex(
          (row) => row.identifier === identifier && row.token === token,
        );
        if (index === -1) return null;
        const [row] = verification.splice(index, 1);
        return row;
      },
    },
  };
}

function setup() {
  const memory = memoryAdapter();
  const loginCodes = createLoginCodeService({
    store: {
      create: async ({ data }) => {
        memory.verification.push({ ...data });
        return data;
      },
      findFirst: async ({ where }) => {
        const rows = memory.verification
          .filter((row) => row.identifier === where.identifier)
          .sort((a, b) => b.expires.getTime() - a.expires.getTime());
        return rows[0] ?? null;
      },
      findUnique: async ({ where }) => {
        const { identifier, token } = where.identifier_token;
        return (
          memory.verification.find((row) => row.identifier === identifier && row.token === token) ??
          null
        );
      },
      updateMany: async ({ where, data }) => {
        for (const row of memory.verification) {
          if (row.identifier === where.identifier && row.token === where.token) {
            row.expires = data.expires;
          }
        }
      },
      deleteMany: async ({ where }) => {
        for (let index = memory.verification.length - 1; index >= 0; index -= 1) {
          if (memory.verification[index].identifier === where.identifier) {
            memory.verification.splice(index, 1);
          }
        }
      },
    },
    sendCode: async () => {},
    isAllowed: (email) => email === OWNER,
    secret: SECRET,
    generateCode: () => "482913",
  });

  const config: AuthConfig = {
    adapter: memory.adapter as unknown as AuthConfig["adapter"],
    providers: [
      {
        id: "cloudflare",
        name: "Email code",
        type: "email",
        from: "TakeChat <login@example.com>",
        maxAge: 600,
        async sendVerificationRequest() {
          throw new Error("unused");
        },
      } as unknown as AuthConfig["providers"][number],
    ],
    callbacks: {
      async signIn({ user }) {
        return user?.email === OWNER;
      },
    },
    pages: { signIn: "/login", error: "/login" },
    session: { strategy: "database" },
    secret: SECRET,
    trustHost: true,
    basePath: "/api/auth",
  };

  async function callback(params: Record<string, string>) {
    const search = new URLSearchParams(params).toString();
    return Auth(new Request(`${ORIGIN}/api/auth/callback/cloudflare?${search}`), config);
  }

  return { memory, loginCodes, callback };
}

describe("sign-in code through Auth.js", () => {
  it("turns a correct code into a database session cookie", async () => {
    const { memory, loginCodes, callback } = setup();
    await loginCodes.issueCode(OWNER);

    const exchanged = await loginCodes.consumeCode(OWNER, "482913");
    expect(exchanged.ok).toBe(true);
    if (!exchanged.ok) return;

    const response = await callback({
      token: exchanged.linkToken,
      email: exchanged.email,
      callbackUrl: "/dashboard",
    });

    expect(response.status).toBe(302);
    expect(new URL(response.headers.get("location") ?? "", ORIGIN).pathname).toBe("/dashboard");
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/authjs\.session-token=/);
    expect(memory.sessions.size).toBe(1);
    expect(memory.users.size).toBe(1);
  });

  it("does not accept a guessed code sent straight to the callback", async () => {
    const { memory, loginCodes, callback } = setup();
    await loginCodes.issueCode(OWNER);

    for (const guess of ["482913", `login-code:${OWNER}:482913:`]) {
      const response = await callback({ token: guess, email: OWNER, callbackUrl: "/dashboard" });
      expect(response.headers.get("set-cookie") ?? "").not.toMatch(/authjs\.session-token=/);
      expect(new URL(response.headers.get("location") ?? "", ORIGIN).pathname).toBe("/login");
    }
    expect(memory.sessions.size).toBe(0);
  });

  it("does not accept a link token twice", async () => {
    const { memory, loginCodes, callback } = setup();
    await loginCodes.issueCode(OWNER);
    const exchanged = await loginCodes.consumeCode(OWNER, "482913");
    if (!exchanged.ok) throw new Error("expected a valid code");

    await callback({ token: exchanged.linkToken, email: OWNER, callbackUrl: "/dashboard" });
    const replay = await callback({ token: exchanged.linkToken, email: OWNER, callbackUrl: "/dashboard" });

    expect(replay.headers.get("set-cookie") ?? "").not.toMatch(/authjs\.session-token=/);
    expect(memory.sessions.size).toBe(1);
  });
});
