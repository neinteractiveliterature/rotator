import { appClient } from "@ballast-js/app/client";
import * as Sentry from "@sentry/react-router";

appClient({
  sentry: {
    sdk: Sentry,
    env: import.meta.env,
    tracing: { tracePropagationTargets: [/^\//] },
    init: {
      // Errors from a dev server aren't production's
      enabled: import.meta.env.PROD,
    },
  },
}).hydrate();
