import nodemailer from "nodemailer";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { buildLoginCodeMessage } from "@/lib/login-code";

export type EmailTransport = "cloudflare" | "resend" | "smtp";

interface CloudflareEmailAddress {
  email: string;
  name?: string;
}

interface CloudflareEmailBinding {
  send(message: {
    to: string;
    from: string | CloudflareEmailAddress;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ messageId: string }>;
}

interface TakeChatCloudflareBindings {
  EMAIL?: CloudflareEmailBinding;
}

function parseEmailSender(value: string): CloudflareEmailAddress {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (!match) return { email: value.trim() };

  const name = match[1].trim().replace(/^["']|["']$/g, "");
  const email = match[2].trim();
  return name ? { email, name } : { email };
}

/** Sends the one-time sign-in code through the configured transport. */
export function createLoginCodeSender(options: {
  transport: EmailTransport;
  from: string;
  smtpServer?: string;
}) {
  return async function sendLoginCode({ to, code }: { to: string; code: string }) {
    const message = buildLoginCodeMessage(code);

    switch (options.transport) {
      case "cloudflare": {
        const { env } = getCloudflareContext();
        const binding = (env as unknown as TakeChatCloudflareBindings).EMAIL;
        if (!binding) {
          throw new Error("The Cloudflare EMAIL binding is not configured");
        }
        await binding.send({ from: parseEmailSender(options.from), to, ...message });
        return;
      }
      case "resend": {
        const apiKey = process.env.RESEND_API_KEY;
        if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ from: options.from, to, ...message }),
        });
        if (!response.ok) {
          throw new Error(`Resend responded with ${response.status}`);
        }
        return;
      }
      case "smtp": {
        if (!options.smtpServer) throw new Error("EMAIL_SERVER is not configured");
        const transporter = nodemailer.createTransport(options.smtpServer);
        await transporter.sendMail({ from: options.from, to, ...message });
        return;
      }
    }
  };
}
