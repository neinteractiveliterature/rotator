import { createMailTransport } from "@ballast-js/mail";
import { sesDelivery } from "@ballast-js/mail/ses";
import { createTransport } from "nodemailer";
import { env } from "~/.server/env";

/**
 * The transport mail leaves through. Deployed, that's the SES API, signed with the function's own role (the `mail()`
 * plugin in ballast.config.ts gives it permission). Locally it's SMTP_URL's server, and without one nothing is sent:
 * messages are formatted and dropped.
 * Called wherever a context is built, so each gets its own, and env() is read when it's needed.
 */
export function buildMailTransport() {
  return createMailTransport({
    smtpUrl: env().SMTP_URL,
    delivery: process.env.AWS_LAMBDA_FUNCTION_NAME
      ? sesDelivery({ region: process.env.AWS_REGION ?? "us-east-1" })
      : () => createTransport({ jsonTransport: true }),
  });
}
