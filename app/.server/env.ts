import { loadEnv } from "@ballast-js/config/env";
import { sstSecrets } from "@ballast-js/config/sst-secrets";
import { manifest } from "~/.server/envManifest";

/**
 * The settings in the manifest, from SST's links where there are some and `process.env` otherwise. Read them through this
 * rather than `process.env`: a linked secret isn't in the environment.
 *
 * It's a function so that each call sees the environment as it is now, which tests change.
 */
export const env = () => loadEnv(manifest, { secrets: sstSecrets });
