import { createPgPool } from "@ballast-js/database/pg/pool";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "~/db/schema";
import { env } from "~/.server/env";

export function connectDb() {
  const DATABASE_URL = env().DATABASE_URL!;

  const db = drizzle({
    // A few connections per Lambda, kept while it's warm, in UTC sessions
    client: createPgPool({ connectionString: DATABASE_URL }),
    casing: "snake_case",
    schema,
    // Queries are logged with their parameters, which include session tokens and people's contact details, so only locally
    logger: !process.env.AWS_LAMBDA_FUNCTION_NAME,
  });

  return db;
}
