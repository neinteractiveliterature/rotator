/**
 * The settings `sst.config.ts` gives the app's functions, and the secrets among them. `env.ts` validates against this and
 * `sst.config.ts` creates the secrets and environment from it, so this file must import nothing from the app.
 */
import { defineConfig, deployed, secret, variable } from "@ballast-js/config";

export const manifest = defineConfig({
  // Required to deploy and in Lambda. Locally, set whichever ones the feature you're working on needs.
  APP_URL_BASE: secret().optionalLocally(),
  DATABASE_URL: secret().optionalLocally(),
  DEFAULT_COUNTRY_CODE: secret().optionalLocally(),
  OAUTH2_SERVER_BASE: secret().optionalLocally(),
  OAUTH2_CLIENT_ID: secret().optionalLocally(),
  OAUTH2_CLIENT_SECRET: secret().optionalLocally(),
  BETTER_AUTH_SECRET: secret().optionalLocally(),
  TWILIO_AUTH_TOKEN: secret().optionalLocally(),
  TWILIO_SID: secret().optionalLocally(),
  // An SST secret too, but passed as a plain variable: Sentry starts from it before the settings are loaded
  SENTRY_DSN: deployed().optionalLocally(),
  // The DSN built into the browser bundle. Not a secret, as it ships to the browser.
  BROWSER_SENTRY_DSN: variable().optional(),
  // For catching mail locally. Never given to a deploy, which sends through the SES API.
  SMTP_URL: variable().optional(),
  JOB_ADAPTER: variable().optional(),
  JOBS_QUEUE_URL: deployed().optionalLocally(),
});
