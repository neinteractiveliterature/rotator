import { asyncAdapter, createJobQueue, testAdapter } from "@ballast-js/jobs";
import { sqsAdapter } from "@ballast-js/jobs/sqs";
import { errors } from "../errors";
import { jobAdapter } from "./env";
import { getJobContext, type JobContext } from "./jobContext.server";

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
    errors.report(error, { tags: { job: jobName ?? "unknown", source } });
  },
});

export const { defineJob } = jobs;
