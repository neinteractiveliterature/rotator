import { RouterContextProvider } from "react-router";
import { setupOAuth2 } from "./oauth2";
import {
  authenticatorContext,
  dbContext,
  defaultCountryCodeContext,
  mailTransportContext,
  readDbContext,
  oauth2StrategyContext,
} from "~/contexts";
import type { CountryCode } from "libphonenumber-js";
import { createTransport } from "nodemailer";
import { connectDb } from "drizzle/db";
import { env } from "~/.server/env";

export async function getLoadContext() {
  const provider = new RouterContextProvider();

  const db = connectDb();

  const { authenticator, oauth2Strategy } = await setupOAuth2(db);

  const mailTransport = createTransport({
    url: env().SMTP_URL,
  });

  provider.set(authenticatorContext, authenticator);
  provider.set(dbContext, db);
  provider.set(readDbContext, db);
  if (env().DEFAULT_COUNTRY_CODE) {
    provider.set(
      defaultCountryCodeContext,
      env().DEFAULT_COUNTRY_CODE as CountryCode
    );
  }
  provider.set(mailTransportContext, mailTransport);
  provider.set(oauth2StrategyContext, oauth2Strategy);

  return provider;
}
