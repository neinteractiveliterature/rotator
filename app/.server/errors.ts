import { createErrorReporter } from "@ballast-js/errors";

/**
 * Where server code reports errors. It logs them until the `sentry()` plugin plugs in Sentry: the web server and the
 * Lambdas each use their own Sentry SDK (see sentry.server.ts and sentry.lambda.ts).
 */
export const errors = createErrorReporter();
