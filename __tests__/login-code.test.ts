import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  authJsTokenDigest,
  buildLoginCodeMessage,
  createLoginCodeService,
  generateSixDigitCode,
  LOGIN_CODE_COOLDOWN_MS,
  LOGIN_CODE_REPEAT_MS,
  LOGIN_CODE_TTL_MS,
  type VerificationTokenRow,
} from "@/lib/login-code";

const SECRET = "test-secret-with-enough-entropy";
const OWNER = "marceloholcomercial@gmail.com";

/** In-memory stand-in for Prisma's verificationToken delegate. */
function createStore() {
  const rows: VerificationTokenRow[] = [];
  const matches = (row: VerificationTokenRow, where: { identifier?: string }) =>
    where.identifier === undefined || row.identifier === where.identifier;
  return {
    rows,
    store: {
      async create({ data }: { data: VerificationTokenRow }) {
        rows.push({ ...data });
        return data;
      },
      async findFirst({ where }: { where: { identifier: string } }) {
        const candidates = rows.filter((row) => matches(row, where));
        candidates.sort((a, b) => b.expires.getTime() - a.expires.getTime());
        return candidates[0] ?? null;
      },
      async findUnique({
        where,
      }: {
        where: { identifier_token: { identifier: string; token: string } };
      }) {
        const { identifier, token } = where.identifier_token;
        return rows.find((row) => row.identifier === identifier && row.token === token) ?? null;
      },
      async updateMany({
        where,
        data,
      }: {
        where: { identifier: string; token: string };
        data: { expires: Date };
      }) {
        for (const row of rows) {
          if (matches(row, where) && row.token === where.token) row.expires = data.expires;
        }
      },
      async deleteMany({ where }: { where: { identifier: string } }) {
        const before = rows.length;
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          if (matches(rows[index], where)) rows.splice(index, 1);
        }
        return { count: before - rows.length };
      },
    },
  };
}

function setup(overrides: { now?: () => number; code?: string; sendCode?: () => Promise<void> } = {}) {
  let clock = 1_800_000_000_000;
  const { store, rows } = createStore();
  const sent: { to: string; code: string }[] = [];
  const sendCode = vi.fn(async (message: { to: string; code: string }) => {
    if (overrides.sendCode) await overrides.sendCode();
    sent.push(message);
  });
  const service = createLoginCodeService({
    store,
    sendCode,
    isAllowed: (email) => email === OWNER,
    secret: SECRET,
    now: overrides.now ?? (() => clock),
    generateCode: () => overrides.code ?? "123456",
    generateLinkToken: () => "link-token-under-test",
  });
  return {
    service,
    rows,
    sent,
    sendCode,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe("issueCode", () => {
  it("sends the code and stores only a keyed digest of it", async () => {
    const { service, rows, sent } = setup({ code: "482913" });

    expect(await service.issueCode(OWNER)).toBe("sent");

    expect(sent).toEqual([{ to: OWNER, code: "482913" }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].identifier).toBe(OWNER);
    expect(rows[0].token).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].token).not.toContain("482913");
  });

  it("stores a digest that Auth.js's own callback hashing cannot reproduce from a guess", async () => {
    const { service, rows } = setup({ code: "482913" });
    await service.issueCode(OWNER);

    const plainSha = createHash("sha256").update(`482913${SECRET}`).digest("hex");
    const prefixed = createHash("sha256").update(`login-code:${OWNER}:482913${SECRET}`).digest("hex");
    expect(rows[0].token).not.toBe(plainSha);
    expect(rows[0].token).not.toBe(prefixed);
  });

  it("refuses an address outside the allowlist without storing or sending anything", async () => {
    const { service, rows, sendCode } = setup();

    expect(await service.issueCode("someone-else@example.com")).toBe("denied");
    expect(rows).toHaveLength(0);
    expect(sendCode).not.toHaveBeenCalled();
  });

  it("normalizes the address before checking the allowlist and storing", async () => {
    const { service, rows } = setup();

    expect(await service.issueCode("  Marceloholcomercial@GMAIL.com ")).toBe("sent");
    expect(rows[0].identifier).toBe(OWNER);
  });

  it("waits out the cooldown before issuing another code", async () => {
    const { service, sendCode, advance } = setup();
    await service.issueCode(OWNER);

    expect(await service.issueCode(OWNER)).toBe("cooldown");
    expect(sendCode).toHaveBeenCalledTimes(1);

    advance(LOGIN_CODE_COOLDOWN_MS);
    expect(await service.issueCode(OWNER)).toBe("sent");
    expect(sendCode).toHaveBeenCalledTimes(2);
  });

  it("keeps only the newest code for an address", async () => {
    const { service, rows, advance } = setup();
    await service.issueCode(OWNER);
    advance(LOGIN_CODE_COOLDOWN_MS);
    await service.issueCode(OWNER);

    expect(rows).toHaveLength(1);
  });

  it("removes the stored code when the email cannot be sent", async () => {
    const { service, rows } = setup({
      sendCode: async () => {
        throw new Error("transport down");
      },
    });

    await expect(service.issueCode(OWNER)).rejects.toThrow("transport down");
    expect(rows).toHaveLength(0);
  });
});

describe("consumeCode", () => {
  it("trades the right code for a link token in the format Auth.js expects", async () => {
    const { service, rows } = setup({ code: "482913" });
    await service.issueCode(OWNER);

    const result = await service.consumeCode(OWNER, "482913");

    expect(result).toEqual({ ok: true, email: OWNER, linkToken: "link-token-under-test" });
    const digest = await authJsTokenDigest("link-token-under-test", SECRET);
    expect(rows.filter((row) => row.token === digest)).toHaveLength(1);
  });

  it("accepts a double tap, even after Auth.js has used the first link token", async () => {
    const { service, rows, advance } = setup({ code: "482913" });
    await service.issueCode(OWNER);
    expect(await service.consumeCode(OWNER, "482913")).toMatchObject({ ok: true });

    const digest = await authJsTokenDigest("link-token-under-test", SECRET);
    rows.splice(rows.findIndex((row) => row.token === digest), 1);
    advance(1_000);

    expect(await service.consumeCode(OWNER, "482913")).toMatchObject({ ok: true });
  });

  it("stops accepting a used code after the repeat window, however often it is repeated", async () => {
    const { service, advance } = setup({ code: "482913" });
    await service.issueCode(OWNER);
    expect(await service.consumeCode(OWNER, "482913")).toMatchObject({ ok: true });
    advance(LOGIN_CODE_REPEAT_MS - 1);
    expect(await service.consumeCode(OWNER, "482913")).toMatchObject({ ok: true });
    advance(1);

    expect(await service.consumeCode(OWNER, "482913")).toEqual({ ok: false });
  });

  it("does not extend a code that is about to expire", async () => {
    const { service, advance } = setup({ code: "482913" });
    await service.issueCode(OWNER);
    advance(LOGIN_CODE_TTL_MS - 1_000);
    expect(await service.consumeCode(OWNER, "482913")).toMatchObject({ ok: true });
    advance(1_000);

    expect(await service.consumeCode(OWNER, "482913")).toEqual({ ok: false });
  });

  it("produces a link token whose stored digest matches Auth.js's createHash", async () => {
    const digest = createHash("sha256").update(`link-token-under-test${SECRET}`).digest("hex");
    expect(await authJsTokenDigest("link-token-under-test", SECRET)).toBe(digest);
  });

  it("retires every open code after a wrong guess", async () => {
    const { service, rows, advance } = setup({ code: "482913" });
    await service.issueCode(OWNER);
    advance(LOGIN_CODE_COOLDOWN_MS);
    await service.issueCode(OWNER);
    expect(rows).toHaveLength(1);

    expect(await service.consumeCode(OWNER, "000000")).toEqual({ ok: false });
    expect(rows).toHaveLength(0);
    expect(await service.consumeCode(OWNER, "482913")).toEqual({ ok: false });
  });

  it("rejects an expired code and retires it", async () => {
    const { service, rows, advance } = setup({ code: "482913" });
    await service.issueCode(OWNER);
    advance(LOGIN_CODE_TTL_MS + 1);

    expect(await service.consumeCode(OWNER, "482913")).toEqual({ ok: false });
    expect(rows).toHaveLength(0);
  });

  it("ignores input that is not six digits without retiring the open code", async () => {
    const { service, rows } = setup({ code: "482913" });
    await service.issueCode(OWNER);

    expect(await service.consumeCode(OWNER, "48291")).toEqual({ ok: false });
    expect(await service.consumeCode(OWNER, "48291a")).toEqual({ ok: false });
    expect(rows).toHaveLength(1);
    expect(await service.consumeCode(OWNER, " 482913 ")).toMatchObject({ ok: true });
  });

  it("denies a valid-looking code for an address outside the allowlist", async () => {
    const { service, rows } = setup();
    rows.push({
      identifier: "someone-else@example.com",
      token: "unused",
      expires: new Date(Date.now() + 60_000),
    });

    expect(await service.consumeCode("someone-else@example.com", "123456")).toEqual({ ok: false });
  });

  it("refuses to run without a secret", async () => {
    const { store } = createStore();
    const service = createLoginCodeService({
      store,
      sendCode: async () => {},
      isAllowed: () => true,
      secret: "",
    });

    await expect(service.issueCode(OWNER)).rejects.toThrow("NEXTAUTH_SECRET");
  });
});

describe("generateSixDigitCode", () => {
  it("always returns six digits", () => {
    for (let index = 0; index < 200; index += 1) {
      expect(generateSixDigitCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe("buildLoginCodeMessage", () => {
  it("puts the code in the message and never a link", () => {
    const message = buildLoginCodeMessage("204817");

    expect(message.text).toContain("204817");
    expect(message.html).toContain("204817");
    expect(message.text).not.toMatch(/https?:\/\//);
    expect(message.html).not.toMatch(/https?:\/\//);
    expect(message.subject).not.toBe("");
  });

  it("refuses anything that is not a six-digit code", () => {
    expect(() => buildLoginCodeMessage("<a href=x>")).toThrow();
    expect(() => buildLoginCodeMessage("12345")).toThrow();
  });
});
