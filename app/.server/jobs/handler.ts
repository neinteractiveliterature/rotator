import { createSqsConsumer } from "@ballast-js/jobs/sqs";
import type { SQSHandler } from "aws-lambda";
import { errors } from "../errors";
import { jobs, setJobErrorReporter } from "./defineJob";
import { withSentry } from "./sentry";
// Importing the jobs registers them (defineJob's side effect) before the first record is processed.
import "./index";

setJobErrorReporter((error) => errors.report(error));

/** The one consumer for the shared Jobs queue. A failed message is retried on its own (partial batch failure). */
export const handler: SQSHandler = withSentry(createSqsConsumer(jobs));
