import { currentSecret } from "@ballast-js/auth/better-auth";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth } from "better-auth/plugins";
import { createRemoteJWKSet } from "jose";
import { accountsTable, sessionsTable, usersTable, verificationsTable } from "~/db/schema";
import { db } from "~/.server/db/connection";
import { env } from "~/.server/env";
import { profileFromAccessToken, revokeToken } from "~/.server/intercodeAuth";

export const INTERCODE_PROVIDER_ID = "intercode";

const serverBase = env().OAUTH2_SERVER_BASE ?? "";
const clientId = env().OAUTH2_CLIENT_ID ?? "";
const clientSecret = env().OAUTH2_CLIENT_SECRET ?? "";
const intercodeKeys = createRemoteJWKSet(new URL("/oauth/discovery/keys", serverBase));

/** The tokens are revoked at sign-in, so there's nothing worth keeping */
const withoutTokens = async () => ({ data: { accessToken: null, refreshToken: null, idToken: null } });

export const auth = betterAuth({
  // The setting can also carry the previous secret, during a rotation
  secret: currentSecret(env().BETTER_AUTH_SECRET!),
  // Not worked out from each request's Host header: the callback URL must be exactly the one registered at Intercode
  baseURL: env().APP_URL_BASE,
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: usersTable,
      sessions: sessionsTable,
      accounts: accountsTable,
      verifications: verificationsTable,
    },
  }),
  advanced: { database: { generateId: "serial" } },
  databaseHooks: {
    account: { create: { before: withoutTokens }, update: { before: withoutTokens } },
  },
  plugins: [
    genericOAuth({
      config: [
        {
          providerId: INTERCODE_PROVIDER_ID,
          clientId,
          clientSecret,
          // Fixed rather than discovered: discovery would hold up every request on a cold start, webhooks included
          authorizationUrl: new URL("/oauth/authorize", serverBase).toString(),
          tokenUrl: new URL("/oauth/token", serverBase).toString(),
          scopes: ["openid", "public"],
          pkce: true,
          accountSubject: ({ profile }) => String(profile.id),
          getUserInfo: async (tokens) => {
            if (!tokens.accessToken) return null;
            try {
              return await profileFromAccessToken(tokens.accessToken, intercodeKeys);
            } finally {
              // Revoking the refresh token revokes its access token too
              await revokeToken(
                tokens.refreshToken ?? tokens.accessToken,
                tokens.refreshToken ? "refresh_token" : "access_token",
                { serverBase, clientId, clientSecret },
              );
            }
          },
        },
      ],
    }),
  ],
});
