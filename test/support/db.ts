import { createPgTestDatabase } from "@ballast-js/database/pg/testing";
import * as schema from "~/db/schema";

// A database per Vitest worker on TEST_DATABASE_URL's server, a transaction per test file and a savepoint per test.
export const {
  db,
  setupDb,
  teardownDb,
  resetDb,
  rollbackDb,
  stubDbTransactions,
} = createPgTestDatabase({ schema });

export type Db = typeof db;
