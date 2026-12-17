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
      dsn: "https://978d800c75662dbfd3a18ce17453e487@o4506357087076352.ingest.us.sentry.io/4510902749102080",
    },
  },
}).hydrate();
