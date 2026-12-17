import { reactRouter } from "@react-router/dev/vite";
import { sentryReactRouter } from "@sentry/react-router/vite";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

const config = defineConfig((config) => ({
  plugins: [
    ...(process.env.VITEST ? [] : [reactRouter()]),
    sentryReactRouter(
      {
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
      },
      config,
    ),
    tsconfigPaths({ ignoreConfigErrors: true }),
  ],
  ssr: {
    // drizzle is the only thing that imports pg, so pg only goes through this build (and Sentry's build-time
    // instrumentation of it) if drizzle is bundled too
    noExternal: ["drizzle-orm"],
  },
  css: {
    modules: {
      localsConvention: "camelCaseOnly",
    },
    preprocessorOptions: {
      scss: {
        // can't get import to work until Bootstrap supports it
        silenceDeprecations: ["import", "legacy-js-api"],
        quietDeps: true,
      },
    },
  },
  server: {
    allowedHosts: [
      "silkworm-calm-evenly.ngrok-free.app",
      "samus.opossum-bass.ts.net",
    ],
    host: "0.0.0.0",
  },
  test: {
    env: {
      OAUTH2_SERVER_BASE: "http://localhost",
      APP_URL_BASE: "http://localhost:3000",
      // The Postgres server the database tests run against (each test worker makes its own database on it; see
      // test/support/db.ts). Set TEST_DATABASE_URL to use a different one.
      TEST_DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgres://postgres@localhost/rotator_test",
      SKIP_TWILIO_WEBHOOK_VALIDATION: "true",
      JOB_ADAPTER: "test",
      SECRET_KEY_BASE: "test-secret-key-base",
    },
    coverage: {
      enabled: process.env["COVERAGE"] ? true : false,
      include: ["app/**/*.{js,jsx,ts,tsx}"],
      reportsDirectory: "./coverage",
      reporter: ["text", "cobertura"],
      reportOnFailure: true,
    },
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setupTests.ts"],
    testTimeout: 10000,
    reporters: [
      "default",
      ["junit", { outputFile: "./test/reports/TEST-jest.xml" }],
      ["html", { outputFile: "./test/html_reports/jest-report.html" }],
    ],
    server: {
      deps: {
        inline: ["@neinteractiveliterature/litform"],
      },
    },
  },
}));

export default config;
