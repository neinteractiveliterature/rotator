/* eslint-disable @typescript-eslint/triple-slash-reference */
/// <reference path="./.sst/platform/config.d.ts" />

const COPY_FILES = [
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
    // app code reads through env(), and the rest as variables. sstAppInfra applies the same environment, links and
    // permissions to each of them, and makes whatever runs app code wait for the migrations. What it creates besides
    // the web app comes from the plugins in ballast.config.ts.
    // Production's settings come from neil-terraform, which writes its secrets to SSM (its rotator.tf). They're read at
    // deploy time, so changing one there needs only a deploy here. Other stages have no parameters, and use
    // `sst secret set` as usual.
    const fromSsm = (name: string) =>
      aws.ssm.getParameterOutput({
        name: `/rotator/production/${name}`,
        withDecryption: true,
      }).value;

    const { sstAppInfra } = await import("@ballast-js/app/sst");
    const { default: config } = await import("./ballast.config");
    await sstAppInfra({
      config,
      values: {
        ...($app.stage === "production"
          ? {
              APP_URL_BASE: "https://rotator.interactiveliterature.org",
              DEFAULT_COUNTRY_CODE: "US",
              OAUTH2_SERVER_BASE: "https://www.neilhosting.net",
              BETTER_AUTH_SECRET: fromSsm("BETTER_AUTH_SECRET"),
              DATABASE_URL: fromSsm("DATABASE_URL"),
              OAUTH2_CLIENT_ID: fromSsm("OAUTH2_CLIENT_ID"),
              OAUTH2_CLIENT_SECRET: fromSsm("OAUTH2_CLIENT_SECRET"),
              TWILIO_AUTH_TOKEN: fromSsm("TWILIO_AUTH_TOKEN"),
              TWILIO_SID: fromSsm("TWILIO_SID"),
              SENTRY_DSN: fromSsm("SENTRY_DSN"),
            }
          : { SENTRY_DSN: new sst.Secret("SENTRY_DSN").value }),
        BROWSER_SENTRY_DSN:
          "https://978d800c75662dbfd3a18ce17453e487@o4506357087076352.ingest.us.sentry.io/4510902749102080",
      },
      copyFiles: COPY_FILES,
      pluginOptions: {
        database: {
          function: {
            nodejs: {
              loader: {
                ".node": "file",
                ".pem": "text",
              },
            },
          },
        },
        jobs: {
          // Keeps a backlog from using up the database's connections
          maximumConsumers: 2,
          alarmTopicArn: alertsTopic?.arn,
          function: {
            memory: "256 MB",
            nodejs: { loader: { ".node": "file" } },
          },
        },
      },
      web: {
        name: "Rotator",
        // The database allows 150 connections and is shared with other apps. This is Rotator's share: at most 5 web
        // Lambdas, plus the 2 jobs consumers and 1 sweep (pluginOptions above), each with a pool of up to 3.
        concurrency: { databaseConnections: 24, poolSize: 3 },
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
