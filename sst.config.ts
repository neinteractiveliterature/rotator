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

async function deleteSourceMaps(dir: string) {
  const fs = await import("node:fs");
  const path = await import("node:path");
  for (const entry of await fs.promises.readdir(dir, {
    withFileTypes: true,
  })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await deleteSourceMaps(entryPath);
    } else if (entry.name.endsWith(".map")) {
      await fs.promises.rm(entryPath);
    }
  }
}

async function loadSentryBuildEnv() {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const envFilePath = path.join(process.cwd(), ".env.sentry-build-plugin");
  if (!fs.existsSync(envFilePath)) return;
  for (const line of fs.readFileSync(envFilePath, "utf-8").split("\n")) {
    const match = line.match(/^([^=\s#][^=]*)=(.+)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim();
    }
  }
}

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

// Maps the jobs Lambda's stack frames back to source in Sentry: injects debug IDs into the bundle, uploads its source
// maps, and strips the .map files from the deployed zip. (The web app's source maps are uploaded by the Sentry Vite
// plugin during `react-router build`.)
async function processSentrySourceMaps(dir: string) {
  await loadSentryBuildEnv();
  // Not a literal, so that SST's esbuild leaves the CLI for Node to load from node_modules. Bundled into the config, it
  // can't find the files it loads lazily and the deploy fails
  const specifier: string = "@sentry/cli";
  const { default: createSentrySDK } = (await import(specifier)) as typeof import("@sentry/cli");

  const authToken = process.env.SENTRY_AUTH_TOKEN;
  const org = process.env.SENTRY_ORG;
  const project = process.env.SENTRY_PROJECT;
  // limitToTarget: false, because otherwise the CLI limits the session to the project and refuses the call that
  // finishes an upload, which belongs to the organization
  const sentry = createSentrySDK({
    token: authToken,
    org,
    project,
    limitToTarget: false,
  });

  // Injecting is a local file operation, so it always runs
  await sentry.sourcemap.inject({ directory: dir });

  if (!authToken || !org || !project) {
    console.log(
      "[Sentry] Skipping Lambda sourcemap upload: set SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT",
    );
  } else {
    // In CI the upload would otherwise wait for Sentry to process the files, which the deploy has no need to do
    await sentry.sourcemap.upload({ directory: dir, noWait: true });
  }

  // The injected debug IDs are all Sentry needs; the .map files are never read by Node at runtime
  await deleteSourceMaps(dir);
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

    // Anything in JobsDLQ is a job that failed all of its attempts. This topic hears about it in production; add the
    // subscriptions (email, Slack, ...) that should.
    const alertsTopic =
      $app.stage === "production" ? new aws.sns.Topic("JobsAlerts") : undefined;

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
          },
        },
      },
      { dependsOn: [migrator.invocation] },
    );
  },
});
