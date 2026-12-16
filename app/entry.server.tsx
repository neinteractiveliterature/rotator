import "../instrument.server.mjs";
import { sentryAdapter } from "@ballast-js/errors/sentry";
import * as Sentry from "@sentry/react-router";
import { PassThrough } from "node:stream";

import type { EntryContext } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { ServerRouter } from "react-router";
import { isbot } from "isbot";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";
import { errors } from "./.server/errors";

errors.use(sentryAdapter(Sentry));

const reportError = Sentry.createSentryHandleError({
  logErrors: true,
});

// TEMPORARY: server errors have stopped arriving in Sentry, and it doesn't happen locally. These `[sentry-check]` lines,
// and `debug` in instrument.server.mjs, show where an event is lost. Remove them once that's known.
Sentry.getClient()?.on("afterSendEvent", (event, response) => {
  console.log("[sentry-check] sent", { type: event.type ?? "error", eventId: event.event_id, status: response.statusCode });
});

export const handleError: typeof reportError = async (error, args) => {
  const client = Sentry.getClient();
  console.log("[sentry-check] reporting", {
    hasClient: !!client,
    hasDsn: !!client?.getDsn(),
    aborted: args.request.signal.aborted,
  });
  await reportError(error, args);
  const flushed = await Sentry.flush(2000);
  console.log("[sentry-check] done", { eventId: Sentry.lastEventId(), flushed });
};

export const streamTimeout = 5_000;

function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  // loadContext: AppLoadContext
  routerContext: EntryContext,
) {
  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const userAgent = request.headers.get("user-agent");

    // Ensure requests from bots and SPA Mode renders wait for all content to load before responding
    // https://react.dev/reference/react-dom/server/renderToPipeableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
    const readyOption: keyof RenderToPipeableStreamOptions =
      (userAgent && isbot(userAgent)) || routerContext.isSpaMode
        ? "onAllReady"
        : "onShellReady";

    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} />,
      {
        [readyOption]() {
          shellRendered = true;
          const body = new PassThrough();
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );

          pipe(Sentry.getMetaTagTransformer(body));
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          // Log streaming rendering errors from inside the shell.  Don't log
          // errors encountered during initial shell rendering since they'll
          // reject and get logged in handleDocumentRequest.
          if (shellRendered) {
            console.error(error);
          }
        },
      },
    );

    // Abort the rendering stream after the `streamTimeout` so it has time to
    // flush down the rejected boundaries
    setTimeout(abort, streamTimeout + 1000);
  });
}

export default Sentry.wrapSentryHandleRequest(handleRequest);
