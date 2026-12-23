import type { SentryLambdaOptions } from "@ballast-js/errors/sentry/lambda";
import * as Sentry from "@sentry/aws-serverless";
import { errors } from "./errors";
import { dataCollection } from "./sentryDataCollection";

const dsn = process.env.SENTRY_DSN;

/**
 * Sentry for the Lambdas whose handlers `appInfra` generates (the jobs consumer and the migrator). Uses
 * @sentry/aws-serverless because it knows about the Lambda execution model (flush before the container freezes, report
 * an invocation timing out).
 */
export default {
  sdk: Sentry,
  init: dsn
    ? {
        dsn,
        tracesSampleRate: 1.0,
        dataCollection,
        debug: !!process.env.SENTRY_DEBUG_LOGGING,
      }
    : undefined,
  errors,
} satisfies SentryLambdaOptions;
