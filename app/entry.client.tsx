import { skipRoutineErrors } from "@ballast-js/errors/react-router";
import * as Sentry from "@sentry/react-router";
import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

Sentry.init({
  // Errors from a dev server aren't production's
  enabled: import.meta.env.PROD,
  dsn: "https://978d800c75662dbfd3a18ce17453e487@o4506357087076352.ingest.us.sentry.io/4510902749102080",
  integrations: [Sentry.reactRouterTracingIntegration()],
  tracesSampleRate: 1.0,
  tracePropagationTargets: [/^\//, /^https:\/\/yourserver\.io\/api/],
});

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter onError={skipRoutineErrors(Sentry.sentryOnError)} />
    </StrictMode>
  );
});