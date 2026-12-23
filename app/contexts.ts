import { createAuthContexts } from "@ballast-js/auth";
import { createContext } from "react-router";
import type { Session } from "better-auth";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ReadDb } from "./.server/db";
import * as schema from "~/db/schema";
import type { CountryCode } from "libphonenumber-js";
import type { Transporter } from "nodemailer";
import type { InferSelectModel } from "drizzle-orm";

/** The signed-in user (or null) and their session, set by the auth() plugin's middleware */
export const authContexts = createAuthContexts<InferSelectModel<typeof schema.usersTable>, Session>();
export const { userContext: currentUserContext, sessionContext } = authContexts;
export const dbContext = createContext<NodePgDatabase<typeof schema>>();
/**
 * The database handle routes use: the read-only slice of `dbContext`, so that request-handling code has to go through a
 * *.server.ts function that owns its invariants to write anything.
 */
export const readDbContext = createContext<ReadDb>();
export const defaultCountryCodeContext = createContext<CountryCode>("US");
export const mailTransportContext = createContext<Transporter>();