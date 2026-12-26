import NextAuth, { type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db/client";
import { ensureWorkspaceForUser, getPrimaryWorkspace } from "@/lib/workspace";
import { isEmailAllowedToSignIn } from "@/lib/env";
import { createLoginCodeService, LOGIN_CODE_TTL_MS } from "@/lib/login-code";
import { createLoginCodeSender, type EmailTransport } from "@/lib/login-code-email";

type AdapterPrismaClient = Parameters<typeof PrismaAdapter>[0];

const emailFrom = process.env.EMAIL_FROM ?? "TakeChat <login@example.com>";
const smtpServer = process.env.EMAIL_SERVER;
const requestedEmailTransport = process.env.EMAIL_PROVIDER?.trim().toLowerCase();

function resolveEmailTransport(): EmailTransport {
  if (!requestedEmailTransport) return smtpServer ? "smtp" : "resend";
  if (
    requestedEmailTransport === "cloudflare" ||
    requestedEmailTransport === "resend" ||
    requestedEmailTransport === "smtp"
  ) {
    return requestedEmailTransport;
  }
  throw new Error("EMAIL_PROVIDER must be cloudflare, resend, or smtp");
}

const emailTransport = resolveEmailTransport();
if (emailTransport === "smtp" && !smtpServer) {
  throw new Error("EMAIL_SERVER is required when EMAIL_PROVIDER=smtp");
}

/**
 * Provider id the callback route is served under. It differs per transport,
 * so it is derived here rather than hardcoded at the call site.
 */
export const EMAIL_PROVIDER_ID =
  emailTransport === "smtp"
    ? "nodemailer"
    : emailTransport === "cloudflare"
      ? "cloudflare"
      : "resend";

/**
 * Issues and checks the one-time sign-in codes. See
 * lib/login-code.ts for why codes are not handed to Auth.js's own email flow.
 */
export const loginCodes = createLoginCodeService({
  store: {
    create: (args) => prisma.verificationToken.create(args),
    findFirst: (args) => prisma.verificationToken.findFirst(args),
    findUnique: (args) => prisma.verificationToken.findUnique(args),
    updateMany: (args) => prisma.verificationToken.updateMany(args),
    deleteMany: (args) => prisma.verificationToken.deleteMany(args),
  },
  sendCode: createLoginCodeSender({
    transport: emailTransport,
    from: emailFrom,
    smtpServer,
  }),
  isAllowed: isEmailAllowedToSignIn,
  secret: process.env.NEXTAUTH_SECRET ?? "",
});

const emailProvider = {
  id: EMAIL_PROVIDER_ID,
  name: "Email code",
  type: "email" as const,
  from: emailFrom,
  maxAge: LOGIN_CODE_TTL_MS / 1000,
  // Codes are issued by loginCodes. Auth.js must never send its own token,
  // because the callback would then accept a token that was emailed.
  async sendVerificationRequest() {
    throw new Error("Email sign-in codes are issued by loginCodes.issueCode");
  },
};

export const authConfig = {
  adapter: PrismaAdapter(prisma as unknown as AdapterPrismaClient),
  providers: [emailProvider],
  callbacks: {
    // Runs when a code is exchanged for a session, so an address outside
    // ALLOWED_EMAILS never gets one even with a valid code.
    async signIn({ user }) {
      return isEmailAllowedToSignIn(user?.email);
    },
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (user.id) {
        await ensureWorkspaceForUser(user.id, user.email);
      }
    },
  },
  pages: {
    signIn: "/login",
    // Auth.js sends failed callbacks here, so the login page can show a message.
    error: "/login",
  },
  session: {
    strategy: "database",
  },
  trustHost: true,
  secret: process.env.NEXTAUTH_SECRET,
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);

export async function getCurrentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

export async function getCurrentWorkspaceId(): Promise<string | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const workspace = await getPrimaryWorkspace(userId);
  if (workspace) return workspace.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  const createdWorkspace = await ensureWorkspaceForUser(userId, user?.email);
  return createdWorkspace.id;
}
