import { createPgWorkClaims } from "@ballast-js/jobs/pg/claims";
import { createDefineSweep } from "@ballast-js/jobs/sweeps";
import { connectDb } from "drizzle/db";
import { workClaims } from "~/db/schema";
import { errors } from "../errors";
import type { SWEEPS } from "./schedules";

const defineSweep = createDefineSweep<keyof typeof SWEEPS>({
  onError: (error, { sweepName }) => {
    console.error(`Sweep "${sweepName}" failed:`, error);
    errors.report(error, { tags: { sweep: sweepName } });
  },
});

/** Deletes old records of sent notifications, and reports any that keep being retried without finishing */
export const handler = defineSweep("prune-work-claims", (now) =>
  createPgWorkClaims({ db: connectDb(), table: workClaims }).pruneAndReportWork(now, {
    errors,
  }),
);
