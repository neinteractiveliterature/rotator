import type { MiddlewareFunction } from "react-router";
import {
  dbContext,
  defaultCountryCodeContext,
  mailTransportContext,
  readDbContext,
} from "~/contexts";
import type { CountryCode } from "libphonenumber-js";
import { db } from "~/.server/db/connection";
import { env } from "~/.server/env";
import { buildMailTransport } from "~/.server/mailTransport.server";

const mailTransport = buildMailTransport();

export const initializeContextMiddleware: MiddlewareFunction = async ({
  context,
}) => {
  // Only run on the server
  if (!import.meta.env.SSR) {
    return;
  }

  context.set(dbContext, db);
  context.set(readDbContext, db);
  if (env().DEFAULT_COUNTRY_CODE) {
    context.set(
      defaultCountryCodeContext,
      env().DEFAULT_COUNTRY_CODE as CountryCode,
    );
  }
  context.set(mailTransportContext, mailTransport);
};
