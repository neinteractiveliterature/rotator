// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import { manifest } from "~/.server/envManifest";
import { buildMailTransport } from "~/.server/mailTransport.server";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Which of nodemailer's transports it is */
const transportName = () => buildMailTransport().transporter.name;

describe("buildMailTransport", () => {
  test("uses the SES API in Lambda", () => {
    vi.stubEnv("SMTP_URL", "");
    vi.stubEnv("AWS_LAMBDA_FUNCTION_NAME", "rotator-test");
    // In Lambda, loading the settings insists on everything a deploy gives the function
    for (const [name, setting] of Object.entries(manifest)) {
      if (setting.kind === "secret") vi.stubEnv(name, "stand-in");
    }
    expect(transportName()).toBe("SESTransport");
  });

  test("uses SMTP_URL's server where there is one", () => {
    vi.stubEnv("SMTP_URL", "smtp://localhost:1025");
    expect(transportName()).toBe("SMTP");
  });

  test("sends nothing locally without SMTP_URL", () => {
    vi.stubEnv("SMTP_URL", "");
    vi.stubEnv("AWS_LAMBDA_FUNCTION_NAME", "");
    expect(transportName()).toBe("JSONTransport");
  });
});
