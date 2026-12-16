import { createErrorReporter } from "@ballast-js/errors";

/**
 * Where server code reports errors. It logs them until an entry point plugs in a tracker: the web server and the jobs
 * Lambda each use their own Sentry SDK (see entry.server.tsx and jobs/sentry.ts).
 */
export const errors = createErrorReporter();
