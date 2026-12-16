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

// The release the Sentry SDKs tag events with. It has to match the release the web build's source maps are uploaded
// under, which the Sentry build plugin names from GITHUB_SHA in CI and from the current git commit otherwise.
async function sentryRelease() {
  if (process.env.SENTRY_RELEASE) return process.env.SENTRY_RELEASE;
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  const { execSync } = await import("node:child_process");
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();
  } catch {
    return undefined;
  }
}

// Maps a Lambda's stack frames back to source in Sentry: injects debug IDs into the bundle, uploads its source maps, and
// strips the .map files from the deployed zip. Used for the jobs Lambda and the web server, which SST bundles itself.
// (The browser's maps are uploaded by the Sentry Vite plugin during `react-router build`.)
async function processSentrySourceMaps(dir: string) {
  const { uploadSourceMaps } = await import("@ballast-js/errors/sentry/sourcemaps");
  await uploadSourceMaps(dir);
}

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
    const APP_URL_BASE = new sst.Secret("APP_URL_BASE");
    const DATABASE_URL = new sst.Secret("DATABASE_URL");
    const DEFAULT_COUNTRY_CODE = new sst.Secret("DEFAULT_COUNTRY_CODE");
    const OAUTH2_SERVER_BASE = new sst.Secret("OAUTH2_SERVER_BASE");
    const OAUTH2_CLIENT_ID = new sst.Secret("OAUTH2_CLIENT_ID");
    const OAUTH2_CLIENT_SECRET = new sst.Secret("OAUTH2_CLIENT_SECRET");
    const SECRET_KEY_BASE = new sst.Secret("SECRET_KEY_BASE");
    const SENTRY_DSN = new sst.Secret("SENTRY_DSN");
    const SMTP_URL = new sst.Secret("SMTP_URL");
    const TWILIO_AUTH_TOKEN = new sst.Secret("TWILIO_AUTH_TOKEN");
    const TWILIO_SID = new sst.Secret("TWILIO_SID");

    const release = await sentryRelease();

    // Runs the migrations on every deploy (drizzle/migrate.ts). Whatever runs app code depends on the invocation, so
    // that it isn't deployed before the schema it expects.
    const { databaseMigratorInfra } = await import("@ballast-js/database/sst");
    const migrator = databaseMigratorInfra({
      handler: "drizzle/migrate.handler",
      copyFiles: COPY_FILES,
      environment: {
        DATABASE_URL: DATABASE_URL.value,
      },
      runtime: "nodejs22.x",
      nodejs: {
        loader: {
          ".node": "file",
          ".pem": "text",
        },
      },
    });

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

    // Side effects of Twilio webhooks (texts and emails to responders) run as background jobs, so a slow or retried
    // webhook can't send them twice. Every job shares this one queue and is dispatched by name (app/.server/jobs).
    const { jobsQueueInfra } = await import("@ballast-js/jobs/sst");
    const jobs = jobsQueueInfra("Jobs", { alarmTopicArn: alertsTopic?.arn });

    // The jobs consumer and the web app both talk to the database, SMTP and Twilio
    const appEnvironment = {
      APP_URL_BASE: APP_URL_BASE.value,
      DATABASE_URL: DATABASE_URL.value,
      DEFAULT_COUNTRY_CODE: DEFAULT_COUNTRY_CODE.value,
      OAUTH2_SERVER_BASE: OAUTH2_SERVER_BASE.value,
      OAUTH2_CLIENT_ID: OAUTH2_CLIENT_ID.value,
      OAUTH2_CLIENT_SECRET: OAUTH2_CLIENT_SECRET.value,
      SECRET_KEY_BASE: SECRET_KEY_BASE.value,
      SENTRY_DSN: SENTRY_DSN.value,
      // Read by the Sentry SDKs themselves, which otherwise tag every event with the default environment and no release
      SENTRY_ENVIRONMENT: $app.stage,
      ...(release ? { SENTRY_RELEASE: release } : {}),
      SMTP_URL: SMTP_URL.value,
      TWILIO_AUTH_TOKEN: TWILIO_AUTH_TOKEN.value,
      TWILIO_SID: TWILIO_SID.value,
      JOB_ADAPTER: "sqs",
      JOBS_QUEUE_URL: jobs.queue.url,
    };

    jobs.subscribe(
      {
        handler: "app/.server/jobs/handler.handler",
        runtime: "nodejs22.x",
        nodejs: { sourcemap: true, loader: { ".node": "file" } },
        copyFiles: COPY_FILES,
        hook: { postbuild: (dir) => processSentrySourceMaps(dir) },
        memory: "256 MB",
        environment: appEnvironment,
      },
      { dependsOn: [migrator.invocation] },
    );

    new sst.aws.React(
      "Rotator",
      {
        domain: {
          name: "rotator.interactiveliterature.org",
          dns: sst.cloudflare.dns(),
        },
        environment: appEnvironment,
        permissions: [
          // lets .perform() enqueue jobs
          { actions: ["sqs:SendMessage"], resources: [jobs.queue.arn] },
        ],
        server: {
          runtime: "nodejs22.x",
          loader: {
            ".node": "file",
          },
        },
        transform: {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          server(args, _opts, _name) {
            if (args.copyFiles && Array.isArray(args.copyFiles)) {
              args.copyFiles.concat(COPY_FILES);
            } else {
              args.copyFiles = COPY_FILES;
            }
            // SST re-bundles the server build, so the maps the Sentry Vite plugin uploads don't match what runs
            args.nodejs = $resolve([args.nodejs]).apply(([nodejs]) => ({ ...nodejs, sourcemap: true }));
            args.hook = { postbuild: (dir) => processSentrySourceMaps(dir) };
          },
        },
      },
      { dependsOn: [migrator.invocation] },
    );
  },
});
