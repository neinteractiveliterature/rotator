import { betterAuthSessions } from "@ballast-js/auth/better-auth";
import { authSessionMiddleware } from "@ballast-js/auth/server";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { RouterContextProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { requireSignedIn, requireSiteAdmin } from "~/.server/authGuards.server";
import authOptions from "~/.server/authOptions";
import { currentUserContext } from "~/contexts";
import { accountsTable, sessionsTable, usersTable } from "~/db/schema";
import { loader as authApi } from "~/routes/auth/api";
import { middleware as siteAdminMiddleware } from "~/routes/layouts/site-admin-required";
import { loader as login } from "~/routes/oauth/login";
import { loader as logout } from "~/routes/oauth/logout";
import { db, resetDb, rollbackDb, setupDb, teardownDb } from "../support/db";
import { argsFor } from "../support/routes";

vi.mock("~/.server/db/connection", async () => ({ db: (await import("../support/db")).db }));

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);
afterEach(rollbackDb);

let signingKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let jwks: unknown;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  signingKey = privateKey;
  jwks = { keys: [{ ...(await exportJWK(publicKey)), alg: "RS256", use: "sig" }] };
});

/** Stands in for Intercode, issuing tokens for `user` and recording what's revoked */
function stubIntercode(user: { id: number | string; email: string; name: string }, { revokeStatus = 200 } = {}) {
  const revoked: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    if (pathname === "/oauth/discovery/keys") return Response.json(jwks);
    if (pathname === "/oauth/token") {
      const accessToken = await new SignJWT({ user })
        .setProtectedHeader({ alg: "RS256" })
        .setExpirationTime("2w")
        .sign(signingKey);
      return Response.json({ access_token: accessToken, refresh_token: "refresh-123", token_type: "Bearer" });
    }
    if (pathname === "/oauth/revoke") {
      revoked.push(new URLSearchParams(await request.text()));
      return new Response(null, { status: revokeStatus });
    }
    throw new Error(`Unexpected request to ${request.url}`);
  });
  return { revoked };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const cookiesFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

/** Goes to the login page, then comes back from Intercode as it would after signing in */
async function signIn(query = "") {
  const started = await login(argsFor<Parameters<typeof login>[0]>()(new Request(`http://localhost:3000/oauth/login${query}`)));
  const authorizeUrl = new URL(started.headers.get("Location")!);
  const callbackUrl = new URL(authorizeUrl.searchParams.get("redirect_uri")!);
  callbackUrl.searchParams.set("code", "the-code");
  callbackUrl.searchParams.set("state", authorizeUrl.searchParams.get("state")!);
  const request = new Request(callbackUrl, { headers: { cookie: cookiesFrom(started) } });
  const finished = await authApi(argsFor<Parameters<typeof authApi>[0]>()(request));
  return { authorizeUrl, finished, cookie: cookiesFrom(finished) };
}

async function currentUserFor(cookie: string) {
  const request = new Request("http://localhost:3000/", { headers: { cookie } });
  const context = new RouterContextProvider();
  const sessionMiddleware = authSessionMiddleware(authOptions.contexts, {
    sessions: betterAuthSessions(authOptions.auth, { secret: authOptions.secret }),
    loadUser: authOptions.loadUser,
  });
  await sessionMiddleware(
    { request, context, params: {}, url: new URL(request.url), pattern: "/" },
    async () => new Response(),
  );
  return context.get(currentUserContext);
}

const pat = { id: 42, email: "pat@example.com", name: "Pat" };

describe("signing in with Intercode", () => {
  test("sends the visitor to Intercode with PKCE, to come back to the registered callback", async () => {
    stubIntercode(pat);
    const { authorizeUrl } = await signIn();
    expect(authorizeUrl.origin + authorizeUrl.pathname).toBe("http://localhost/oauth/authorize");
    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback/intercode");
    expect(authorizeUrl.searchParams.get("scope")).toBe("openid public");
    expect(authorizeUrl.searchParams.get("code_challenge_method")).toBe("S256");
  });

  test("creates a user who isn't a site admin, signed in", async () => {
    stubIntercode(pat);
    const { cookie } = await signIn();
    expect(await currentUserFor(cookie)).toMatchObject({ email: "pat@example.com", name: "Pat", site_admin: false });
    expect(await db.select().from(accountsTable)).toMatchObject([{ providerId: "intercode", accountId: "42" }]);
  });

  test("finds an existing user by their Intercode ID, keeping site_admin", async () => {
    const [user] = await db
      .insert(usersTable)
      .values({ name: "Pat", email: "pat@example.com", emailVerified: true, site_admin: true })
      .returning();
    await db.insert(accountsTable).values({ userId: user.id, providerId: "intercode", accountId: "42" });
    stubIntercode(pat);

    const { cookie } = await signIn();

    expect(await currentUserFor(cookie)).toMatchObject({ id: user.id, site_admin: true });
    expect(await db.select().from(usersTable)).toHaveLength(1);
  });

  test("revokes the refresh token straight away, and saves no tokens, even on a second sign-in", async () => {
    const { revoked } = stubIntercode(pat);
    await signIn();
    await signIn();

    expect(revoked).toHaveLength(2);
    expect(Object.fromEntries(revoked[0])).toEqual({
      token: "refresh-123",
      token_type_hint: "refresh_token",
      client_id: "client-id",
      client_secret: "client-secret",
    });
    expect(await db.select().from(accountsTable)).toMatchObject([
      { accessToken: null, refreshToken: null, idToken: null },
    ]);
  });

  test("still signs in if revoking fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    stubIntercode(pat, { revokeStatus: 500 });
    const { cookie } = await signIn();
    expect(await currentUserFor(cookie)).toMatchObject({ name: "Pat" });
    expect(logged).toHaveBeenCalled();
  });

  test("comes back to the page it started from", async () => {
    stubIntercode(pat);
    const { finished } = await signIn("?returnTo=%2Fschedules%2F3");
    expect(finished.headers.get("Location")).toBe("/schedules/3");
  });

  test("won't come back to another site", async () => {
    stubIntercode(pat);
    const { finished } = await signIn("?returnTo=%2F%2Fevil.example");
    expect(finished.headers.get("Location")).toBe("/");
  });
});

describe("logging out", () => {
  test("ends the session and goes home", async () => {
    stubIntercode(pat);
    const { cookie } = await signIn();
    const request = new Request("http://localhost:3000/oauth/logout", { headers: { cookie } });

    const response = await logout(argsFor<Parameters<typeof logout>[0]>()(request));

    expect(response.headers.get("Location")).toBe("/");
    expect(await db.select().from(sessionsTable)).toHaveLength(0);
    expect(await currentUserFor(cookie)).toBeNull();
  });
});

async function createUser(values: Partial<typeof usersTable.$inferInsert> = {}) {
  const [user] = await db
    .insert(usersTable)
    .values({ email: "admin@example.com", name: "Admin", ...values })
    .returning();
  return user;
}

describe("site admin required layout", () => {
  const contextFor = (user: Awaited<ReturnType<typeof createUser>> | null) => {
    const context = new RouterContextProvider();
    context.set(currentUserContext, user);
    return context;
  };

  /** Runs the layout's guards as React Router would, stopping at the first one that answers */
  async function guard(context: RouterContextProvider, path = "/schedules") {
    const request = new Request(`http://localhost${path}`);
    for (const middleware of siteAdminMiddleware) {
      const response = await middleware(
        { request, context, params: {}, url: new URL(request.url), pattern: "/" },
        async () => new Response(),
      );
      if (response) return response;
    }
    return null;
  }

  test("is made of the two guards, in order", () => {
    expect(siteAdminMiddleware).toEqual([requireSignedIn, requireSiteAdmin]);
  });

  test("sends visitors who aren't signed in to log in, remembering the page", async () => {
    const response = await guard(contextFor(null), "/schedules/3/edit?tab=1");
    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe("/oauth/login?returnTo=%2Fschedules%2F3%2Fedit%3Ftab%3D1");
  });

  test("refuses signed-in users who aren't site admins", async () => {
    const user = await createUser({ site_admin: false });
    await expect(guard(contextFor(user))).rejects.toMatchObject({ status: 403 });
  });

  test("lets site admins through", async () => {
    const user = await createUser({ site_admin: true });
    expect(await guard(contextFor(user))).toBeNull();
  });
});
