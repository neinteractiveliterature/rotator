import { createPool } from "@ballast-js/database/pool";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "~/db/schema";
import { env } from "~/.server/env";

export function connectDb() {
  const DATABASE_URL = env().DATABASE_URL!;

  const db = drizzle({
    // A few connections per Lambda, kept while it's warm, in UTC sessions
    client: createPool({ connectionString: DATABASE_URL }),
    casing: "snake_case",
    schema,
    logger: true,
  });

  return db;
}
