import { createPgWorkClaims } from "@ballast-js/jobs/pg/claims";
import { workClaims } from "~/db/schema";
import type { Db } from "~/.server/db";

/**
 * How long a send stays claimed if its run dies before finishing. It has to be longer than the jobs consumer's timeout
 * (1 minute), so a run that's still going isn't overtaken, and shorter than the queue's visibility timeout (6 minutes),
 * so the redelivered job can take the send over.
 */
const LEASE_MS = 2 * 60_000;

/** One email or text */
export type Send = {
  /** What makes it this send and no other: the message, call or recording it's about, and who it goes to */
  key: string;
  send: () => Promise<unknown>;
};

/**
 * Makes each send that hasn't already been made. A job can run more than once (a retry, or Twilio repeating a webhook),
 * and each send is recorded, so a later run only does what's left. A run that dies between sending and recording it
 * sends again: for someone on call, twice is better than not at all.
 */
export async function sendOnce(db: Db, jobName: string, sends: Send[]) {
  const { processClaimed } = createPgWorkClaims({ db, table: workClaims });

  await processClaimed({
    scope: jobName,
    items: sends,
    keyOf: (item) => item.key,
    act: async (item) => {
      await item.send();
    },
    now: new Date(),
    leaseMs: LEASE_MS,
    concurrency: Math.max(1, sends.length),
    failureMessage: (count) => `${count} notification(s) failed to send`,
  });
}
