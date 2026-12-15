import { asyncAdapter, createJobQueue, testAdapter } from "@ballast-js/jobs";
import { sqsAdapter } from "@ballast-js/jobs/sqs";
import { jobAdapter } from "./env";
import { getJobContext, type JobContext } from "./jobContext.server";

// The web app and the jobs Lambda report to Sentry through different SDKs, so whichever process needs it says how. The
// jobs Lambda does (handler.ts); under the "async" adapter failures are only logged.
let reportToErrorTracker: ((error: unknown) => void) | undefined;

export function setJobErrorReporter(reporter: (error: unknown) => void) {
  reportToErrorTracker = reporter;
}

const adapters = {
  async: asyncAdapter(),
  test: testAdapter(),
  sqs: sqsAdapter({ queueUrl: () => process.env.JOBS_QUEUE_URL }),
};

/**
 * The app's background jobs. Every job shares one queue (JOBS_QUEUE_URL). Delivery is at-least-once, so a handler has
 * to tolerate running twice, and should read the state it needs from the database rather than trust the payload to
 * still be current.
 */
export const jobs = createJobQueue<JobContext>({
  adapter: () => adapters[jobAdapter()],
  context: getJobContext,
  onError: (error, { jobName, source }) => {
    console.error(`Job "${jobName}" failed (${source}):`, error);
    reportToErrorTracker?.(error);
  },
});

export const { defineJob } = jobs;
