/* eslint-disable @typescript-eslint/triple-slash-reference */
/// <reference path="./.sst/platform/config.d.ts" />

const COPY_FILES = [
  {
    from: "drizzle",
    to: "./drizzle",
  },
  {
    from: "rds-global-bundle.pem",
    to: "./rds-global-bundle.pem",
  },
];

export default $config({
  app(input) {
    return {
      name: "rotator",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    // Anything in JobsDLQ is a job that failed all of its attempts. This topic hears about it in production. AWS sends
    // an email subscriber a confirmation link, and nothing is delivered until it's clicked.
    const alertsTopic =
      $app.stage === "production" ? new aws.sns.Topic("JobsAlerts") : undefined;
    if (alertsTopic) {
      new aws.sns.TopicSubscription("JobsAlertsEmail", {
        topic: alertsTopic.arn,
        protocol: "email",
        endpoint: "natbudin@gmail.com",
      });
    }

    // The secrets and environment variables come from the manifest the app validates its settings against
    // (app/.server/envManifest.ts). Every function that runs app code gets all of both: the secrets as links, which
    // app code reads through env(), and the rest as variables. appInfra applies the same environment, links and
    // permissions to each of them, and makes whatever runs app code wait for the migrations.
    const { appInfra } = await import("@ballast-js/app/sst");
    const { manifest } = await import("./app/.server/envManifest");
    await appInfra({
      manifest,
      values: { SENTRY_DSN: new sst.Secret("SENTRY_DSN").value },
      // Tags every function's events with the stage and release, uploads each bundle's source maps, and gives the
      // browser the same (see app/entry.client.tsx). Not a secret: it ships to the browser.
      sentry: {
        browserDsn:
          "https://978d800c75662dbfd3a18ce17453e487@o4506357087076352.ingest.us.sentry.io/4510902749102080",
      },
      copyFiles: COPY_FILES,
      // Runs the migrations on every deploy (drizzle/migrate.ts)
      migrator: {
        handler: "drizzle/migrate.handler",
        function: {
          nodejs: {
            loader: {
              ".node": "file",
              ".pem": "text",
            },
          },
        },
      },
      // Side effects of Twilio webhooks (texts and emails to responders) run as background jobs, so a slow or retried
      // webhook can't send them twice. Every job shares this one queue and is dispatched by name (app/.server/jobs).
      jobs: {
        handler: "app/.server/jobs/handler.handler",
        alarmTopicArn: alertsTopic?.arn,
        function: {
          memory: "256 MB",
          nodejs: { loader: { ".node": "file" } },
        },
      },
      web: {
        name: "Rotator",
        args: {
          domain: {
            name: "rotator.interactiveliterature.org",
            dns: sst.cloudflare.dns(),
          },
          server: {
            runtime: "nodejs22.x",
            loader: {
              ".node": "file",
            },
          },
        },
      },
    });
  },
});
