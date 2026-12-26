// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { defineJob } from "~/.server/jobs/defineJob";
import type { JobContext } from "~/.server/jobs/jobContext.server";

describe("perform", () => {
  test("does nothing in tests", async () => {
    const handler =
      vi.fn<(payload: string, ctx: JobContext) => Promise<void>>();
    const job = defineJob({ name: "test-producer-job", handler });
    await job.perform("payload");
    expect(handler).not.toHaveBeenCalled();
  });
});
