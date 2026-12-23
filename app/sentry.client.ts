import type { SentryAppClientOptions } from "@ballast-js/errors/sentry/client";
import * as Sentry from "@sentry/react-router";

/** The browser's Sentry setup, for the `sentry()` plugin (see ballast.config.ts) */
export default {
  sdk: Sentry,
  env: import.meta.env,
  tracing: { tracePropagationTargets: [/^\//] },
  init: {
    // Errors from a dev server aren't production's
    enabled: import.meta.env.PROD,
  },
} satisfies SentryAppClientOptions;
