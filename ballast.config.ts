// Read by vite.config.ts and sst.config.ts. It's loaded without the app's environment or tsconfig.json's path aliases,
// so what it imports can't rely on either.
import { defineBallast } from "@ballast-js/app/config";
import { auth } from "@ballast-js/auth/plugin";
import { database } from "@ballast-js/database/plugin";
import { sentry } from "@ballast-js/errors/sentry/plugin";
import { jobs, sweeps } from "@ballast-js/jobs/plugin";
import { mail } from "@ballast-js/mail/plugin";
import { manifest } from "./app/.server/envManifest";
import { SWEEPS } from "./app/.server/sweeps/schedules";

export default defineBallast({
  manifest,
  plugins: [
    // Runs the migrations on every deploy, and bundles drizzle so that queries show up in traces
    database({ migrator: true }),
    // Loads the session and the signed-in user on every request
    auth({ server: "./app/.server/authOptions" }),
    // Side effects of Twilio webhooks (texts and emails to responders) run as background jobs, so a slow or retried
    // webhook can't send them twice. Every job shares this one queue and is dispatched by name (app/.server/jobs).
    // The concurrency limit keeps a backlog from using up the database's connections.
    jobs({ queue: "./app/.server/jobs", maximumConcurrency: 2 }),
    // Daily clean-up of the records that stop a job sending twice
    sweeps({ schedules: SWEEPS, handlerDir: "app/.server/sweeps" }),
    // Lets the functions send through the SES API
    mail(),
    sentry({
      client: "./app/sentry.client",
      server: "./app/.server/sentry.server",
      lambda: "./app/.server/sentry.lambda",
      browserDsn: "BROWSER_SENTRY_DSN",
    }),
  ],
});
