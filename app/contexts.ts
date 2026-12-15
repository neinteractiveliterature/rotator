import { createContext } from "react-router";
import type { Authenticator } from "remix-auth";
import type { OAuth2Strategy } from "remix-auth/oauth2";
import type { Strategy } from "remix-auth/strategy";
import { type DBCachedOAuth2Strategy, type AuthResult } from "./.server/oauth2";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ReadDb } from "./.server/db";
import * as schema from "~/db/schema";
import type { CountryCode } from "libphonenumber-js";
import type { Transporter } from "nodemailer";
import type { InferSelectModel } from "drizzle-orm";

export const authenticatorContext =
  createContext<
    Authenticator<{
      oauth2: Strategy<AuthResult, OAuth2Strategy.CallbackOptions>;
    }>
  >();
export const currentUserContext = createContext<InferSelectModel<
  typeof schema.usersTable
> | null>(null);
export const dbContext = createContext<NodePgDatabase<typeof schema>>();
/**
 * The database handle routes use: the read-only slice of `dbContext`, so that request-handling code has to go through a
 * *.server.ts function that owns its invariants to write anything.
 */
export const readDbContext = createContext<ReadDb>();
export const defaultCountryCodeContext = createContext<CountryCode>("US");
export const mailTransportContext = createContext<Transporter>();
export const oauth2StrategyContext =
  createContext<DBCachedOAuth2Strategy<AuthResult>>();
