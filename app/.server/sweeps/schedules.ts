// Loaded by ballast.config.ts, and so by sst.config.ts: import nothing but types here
import type { SweepSchedules } from "@ballast-js/jobs/sweeps";

export const SWEEPS = {
  "prune-work-claims": { every: "1 day" },
} as const satisfies SweepSchedules;
