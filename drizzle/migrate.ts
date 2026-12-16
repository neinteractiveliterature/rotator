import { createMigratorHandler } from "@ballast-js/database/migrator";
import { env } from "~/.server/env";

export const handler = createMigratorHandler({ connectionString: () => env().DATABASE_URL ?? "" });
