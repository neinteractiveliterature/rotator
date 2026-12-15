import { createSqsConsumer } from "@ballast-js/jobs/sqs";
import * as Sentry from "@sentry/aws-serverless";
import type { SQSHandler } from "aws-lambda";
import { jobs, setJobErrorReporter } from "./defineJob";
import { withSentry } from "./sentry";
// Importing the jobs registers them (defineJob's side effect) before the first record is processed.
import "./index";

setJobErrorReporter((error) => Sentry.captureException(error));

/** The one consumer for the shared Jobs queue. A failed message is retried on its own (partial batch failure). */
export const handler: SQSHandler = withSentry(createSqsConsumer(jobs));
