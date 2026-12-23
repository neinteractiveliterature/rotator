import { connectDb } from "drizzle/db";

/** The one connection pool for web requests, shared by the request context and Better Auth */
export const db = connectDb();
