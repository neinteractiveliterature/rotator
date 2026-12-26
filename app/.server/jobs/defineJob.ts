import { createJobQueue } from "@ballast-js/jobs";
import { errors } from "../errors";
import { getJobContext, type JobContext } from "./jobContext.server";

/**
 * The app's background jobs. Every job shares one queue: the sqsJobs() plugin's when
 * deployed. Locally a job runs in-process, and in tests it does nothing. Delivery is at-least-once, so a handler has to
 * tolerate running twice, and should read the state it needs from the database rather than trust the payload to still be
 * current.
 */
export const jobs = createJobQueue<JobContext>({
  context: getJobContext,
  onError: (error, { jobName, source }) => {
    console.error(`Job "${jobName}" failed (${source}):`, error);
    errors.report(error, { tags: { job: jobName ?? "unknown", source } });
  },
});

export const { defineJob } = jobs;
