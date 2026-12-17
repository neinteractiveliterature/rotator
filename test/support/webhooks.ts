import { RouterContextProvider } from "react-router";
import { testAdapter } from "@ballast-js/mail";
import { vi } from "vitest";
import type { JobContext } from "~/.server/jobs/jobContext.server";
import { defaultCountryCodeContext, readDbContext } from "~/contexts";
import { db } from "./db";

export function buildWebhookContext() {
  const context = new RouterContextProvider();
  context.set(readDbContext, db);
  context.set(defaultCountryCodeContext, "US");
  return context;
}

/** A job context on the test database, with fakes for the outside world so tests can assert on what a job sent */
export function buildJobContext() {
  // Messages a job sends are kept, in order, for the test to look at
  const mail = testAdapter();
  const createMessage =
    vi.fn<JobContext["twilioClient"]["messages"]["create"]>();
  const ctx: JobContext = {
    db,
    mailTransport: mail(),
    twilioClient: { messages: { create: createMessage } },
    defaultCountryCode: "US",
  };
  return { ctx, sent: mail.sent, createMessage };
}

export function twilioRequest(path: string, params: Record<string, string>) {
  return new Request(`http://localhost/webhooks/${path}`, {
    method: "POST",
    body: new URLSearchParams(params),
  });
}
