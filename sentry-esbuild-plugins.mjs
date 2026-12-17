// esbuild plugins for the Lambdas that SST bundles (see `nodejs.plugins` in sst.config.ts).
//
// Sentry's `pg` instrumentation hooks the driver as Node loads it. SST inlines the driver into the bundle, so nothing
// is loaded and no database spans were ever recorded. This plugin does the same at build time instead.
//
// It only instruments: sourcemaps are uploaded by processSentrySourceMaps, and the release is set by SENTRY_RELEASE.
import { sentryEsbuildPlugin } from "@sentry/node/esbuild";

export default [
  sentryEsbuildPlugin({
    telemetry: false,
    release: { create: false, inject: false },
    sourcemaps: { upload: false, injectDebugIds: false },
  }),
];
