import { createMailTransport } from "@ballast-js/mail";
import { createTransport } from "nodemailer";
import { env } from "~/.server/env";

/**
 * The transport mail leaves through: SMTP_URL's server. Where SMTP_URL isn't set (local development, as the setting is
 * optional there) nothing is sent: messages are formatted and dropped, instead of failing to reach a server that isn't there.
 * Called wherever a context is built, so each gets its own, and env() is read when it's needed.
 */
export function buildMailTransport() {
  return createMailTransport({
    smtpUrl: env().SMTP_URL,
    delivery: () => createTransport({ jsonTransport: true }),
  });
}
