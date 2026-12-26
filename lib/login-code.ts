/**
 * One-time codes for signing in by email.
 *
 * Auth.js accepts any token whose SHA-256 digest matches a stored verification
 * row. Storing a guessable 6-digit code in that format would let anyone guess
 * against the callback URL, so codes here are stored as HMACs keyed with the
 * server secret. A correct code is traded for a single-use random token, and
 * Auth.js consumes that token to create the session. A wrong code retires every
 * code still open for the address, so each code allows exactly one guess.
 *
 * A correct code keeps working for a few seconds after its first use. A double
 * tap submits the form twice and the browser follows only the last response, so
 * without that window the second request would report a correct code as invalid.
 */

export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000;
export const LOGIN_CODE_COOLDOWN_MS = 60 * 1000;
export const LOGIN_CODE_REPEAT_MS = 15 * 1000;
const LINK_TOKEN_TTL_MS = 2 * 60 * 1000;
const CODE_PATTERN = /^\d{6}$/;
// Largest multiple of 1,000,000 below 2^32, so `value % 1_000_000` is unbiased.
const UNBIASED_LIMIT = 4_294_000_000;

export interface VerificationTokenRow {
  identifier: string;
  token: string;
  expires: Date;
}

/** The part of Prisma's verificationToken delegate this service uses. */
export interface VerificationTokenStore {
  create(args: { data: VerificationTokenRow }): Promise<unknown>;
  findFirst(args: {
    where: { identifier: string };
    orderBy: { expires: "desc" };
  }): Promise<VerificationTokenRow | null>;
  findUnique(args: {
    where: { identifier_token: { identifier: string; token: string } };
  }): Promise<VerificationTokenRow | null>;
  updateMany(args: {
    where: { identifier: string; token: string };
    data: { expires: Date };
  }): Promise<unknown>;
  deleteMany(args: { where: { identifier: string } }): Promise<unknown>;
}

export type IssueCodeResult = "sent" | "cooldown" | "denied";

export type ConsumeCodeResult =
  | { ok: true; email: string; linkToken: string }
  | { ok: false };

export interface LoginCodeServiceOptions {
  store: VerificationTokenStore;
  sendCode: (message: { to: string; code: string }) => Promise<void>;
  isAllowed: (email: string) => boolean;
  secret: string;
  now?: () => number;
  generateCode?: () => string;
  generateLinkToken?: () => string;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateSixDigitCode(): string {
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= UNBIASED_LIMIT);
  return String(value % 1_000_000).padStart(6, "0");
}

function generateLinkToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

async function codeDigest(secret: string, identifier: string, code: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`login-code:${identifier}:${code}`),
  );
  return toHex(new Uint8Array(signature));
}

/** Auth.js stores verification tokens as SHA-256 of the token followed by the secret. */
export async function authJsTokenDigest(token: string, secret: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${token}${secret}`),
  );
  return toHex(new Uint8Array(digest));
}

/** The message sent for a code. It carries the code only, never a link. */
export function buildLoginCodeMessage(code: string) {
  if (!CODE_PATTERN.test(code)) {
    throw new Error("A login code must be exactly six digits");
  }
  const minutes = LOGIN_CODE_TTL_MS / 60_000;
  return {
    subject: "Seu código de acesso ao TakeChat",
    text:
      `Seu código de acesso ao TakeChat é ${code}.\n\n` +
      `Ele expira em ${minutes} minutos. Se você não pediu este código, ignore este e-mail.`,
    html:
      '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px;color:#171717">' +
      '<h1 style="font-size:24px;margin:0 0 16px">TakeChat</h1>' +
      '<p>Use este código para entrar no TakeChat:</p>' +
      `<p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p>` +
      `<p>Ele expira em ${minutes} minutos. Se você não pediu este código, ignore este e-mail.</p>` +
      "</div>",
  };
}

export function createLoginCodeService(options: LoginCodeServiceOptions) {
  const { store, sendCode, isAllowed } = options;
  const now = options.now ?? Date.now;
  const generateCode = options.generateCode ?? generateSixDigitCode;
  const newLinkToken = options.generateLinkToken ?? generateLinkToken;

  function requireSecret(): string {
    if (!options.secret) {
      throw new Error("NEXTAUTH_SECRET is required for email sign-in codes");
    }
    return options.secret;
  }

  return {
    async issueCode(rawEmail: string): Promise<IssueCodeResult> {
      const email = normalizeLoginEmail(rawEmail);
      if (!email || !isAllowed(email)) return "denied";
      const secret = requireSecret();

      const latest = await store.findFirst({
        where: { identifier: email },
        orderBy: { expires: "desc" },
      });
      if (latest) {
        const issuedAt = latest.expires.getTime() - LOGIN_CODE_TTL_MS;
        if (issuedAt + LOGIN_CODE_COOLDOWN_MS > now()) return "cooldown";
      }

      const code = generateCode();
      await store.deleteMany({ where: { identifier: email } });
      await store.create({
        data: {
          identifier: email,
          token: await codeDigest(secret, email, code),
          expires: new Date(now() + LOGIN_CODE_TTL_MS),
        },
      });

      try {
        await sendCode({ to: email, code });
      } catch (error) {
        await store.deleteMany({ where: { identifier: email } });
        throw error;
      }
      return "sent";
    },

    async consumeCode(rawEmail: string, rawCode: string): Promise<ConsumeCodeResult> {
      const email = normalizeLoginEmail(rawEmail);
      const code = rawCode.trim();
      if (!email || !isAllowed(email) || !CODE_PATTERN.test(code)) {
        return { ok: false };
      }
      const secret = requireSecret();

      const row = await store.findUnique({
        where: {
          identifier_token: {
            identifier: email,
            token: await codeDigest(secret, email, code),
          },
        },
      });
      if (!row || row.expires.getTime() <= now()) {
        await store.deleteMany({ where: { identifier: email } });
        return { ok: false };
      }

      // Shorten the code's life instead of deleting it, and never extend it, so
      // repeats cannot keep it alive.
      const repeatUntil = now() + LOGIN_CODE_REPEAT_MS;
      if (row.expires.getTime() > repeatUntil) {
        await store.updateMany({
          where: { identifier: email, token: row.token },
          data: { expires: new Date(repeatUntil) },
        });
      }
      const linkToken = newLinkToken();
      await store.create({
        data: {
          identifier: email,
          token: await authJsTokenDigest(linkToken, secret),
          expires: new Date(now() + LINK_TOKEN_TTL_MS),
        },
      });
      return { ok: true, email, linkToken };
    },
  };
}
