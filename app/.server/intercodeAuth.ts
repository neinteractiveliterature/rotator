import { jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";

const AccessTokenPayload = z.object({
  user: z.object({
    id: z.union([z.number(), z.string()]),
    email: z.string(),
    name: z.string(),
  }),
});

/** Intercode's access token is a signed JWT that says who the user is */
export async function profileFromAccessToken(accessToken: string, getKey: JWTVerifyGetKey) {
  const { payload } = await jwtVerify(accessToken, getKey);
  const { user } = AccessTokenPayload.parse(payload);
  // Intercode only issues tokens for accounts with a confirmed email address
  return { id: String(user.id), email: user.email, name: user.name, emailVerified: true };
}

/**
 * Revokes a token at Intercode. Nothing here uses the tokens after reading the profile, so there's no reason to leave
 * them valid. A failure is only logged: it mustn't stop someone signing in.
 */
export async function revokeToken(
  token: string,
  tokenTypeHint: "access_token" | "refresh_token",
  { serverBase, clientId, clientSecret }: { serverBase: string; clientId: string; clientSecret: string },
) {
  try {
    const response = await fetch(new URL("/oauth/revoke", serverBase), {
      method: "POST",
      body: new URLSearchParams({
        token,
        token_type_hint: tokenTypeHint,
        client_id: clientId,
        client_secret: clientSecret,
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`Intercode answered ${response.status}`);
  } catch (error) {
    console.error("Couldn't revoke the Intercode token", error);
  }
}
