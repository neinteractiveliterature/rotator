import { describe, expect, it } from "vitest";
import { loader } from "~/routes/not-found";

describe("not-found route", () => {
  it("answers 404", () => {
    let thrown: unknown;
    try {
      loader();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ init: { status: 404 } });
  });
});
