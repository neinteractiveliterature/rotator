import { appServer } from "@ballast-js/app/server";
import * as Sentry from "@sentry/react-router";
import { errors } from "./.server/errors";
import { sentryOptions } from "./.server/sentryOptions";

const dsn = process.env.SENTRY_DSN;

const server = appServer({
  errors,
  sentry: {
    sdk: Sentry,
    init: dsn ? sentryOptions(dsn) : undefined,
    // Page and loader spans, with the page's trace continued in the browser
    tracing: true,
  },
});

// React Router reads these by name. Take all three: `instrumentations` holds each response until the report is sent,
// before the Lambda can freeze.
export const { handleError, instrumentations, streamTimeout } = server;

export default server.handleRequest;
