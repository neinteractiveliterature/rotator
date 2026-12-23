import type { SentryServerEntryOption } from "@ballast-js/errors/sentry/server";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import * as Sentry from "@sentry/react-router";
import type { ErrorEvent } from "@sentry/react-router";
import { dataCollection } from "./sentryDataCollection";

const dsn = process.env.SENTRY_DSN;

/** The web server's Sentry setup, for the `sentry()` plugin (see ballast.config.ts) */
export default {
  sdk: Sentry,
  init: dsn
    ? {
        dsn,
        dataCollection,
        integrations: [nodeProfilingIntegration()],
        tracesSampleRate: 1.0, // Capture 100% of the transactions
        profilesSampleRate: 1.0, // profile every transaction
        beforeSend(event: ErrorEvent) {
          // Filter out 404s from error reporting
          if (event.exception) {
            const error = event.exception.values?.[0];
            if (
              error?.type === "NotFoundException" ||
              error?.value?.includes("404")
            ) {
              return null;
            }
          }
          return event;
        },
      }
    : undefined,
  // Page and loader spans, with the page's trace continued in the browser
  tracing: true,
} satisfies SentryServerEntryOption;
