// @vitest-environment node
import { Authenticator } from "remix-auth";
import type { OAuth2Strategy } from "remix-auth/oauth2";
import { Strategy } from "remix-auth/strategy";
import { RouterContextProvider, redirect } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { requireSignedIn, requireSiteAdmin } from "~/.server/authGuards.server";
import { sessionMiddleware } from "~/.server/authMiddleware.server";
import { DBCachedOAuth2Strategy, type AuthResult } from "~/.server/oauth2";
import {
  authenticatorContext,
  currentUserContext,
  dbContext,
  oauth2StrategyContext,
} from "~/contexts";
import { usersTable } from "~/db/schema";
import { middleware as siteAdminMiddleware } from "~/routes/layouts/site-admin-required";
import { loader as login } from "~/routes/oauth/login";
import { loader as logout } from "~/routes/oauth/logout";
import { loader as oauthRedirect } from "~/routes/oauth/redirect";
import { commitSession, getSession } from "~/sessions.server";
import { db, resetDb, rollbackDb, setupDb, teardownDb } from "../support/db";
import { argsFor } from "../support/routes";

beforeAll(setupDb);
afterAll(teardownDb);
beforeEach(resetDb);
afterEach(rollbackDb);

let userCounter = 0;
async function createUser(values: Partial<typeof usersTable.$inferInsert> = {}) {
  const n = ++userCounter;
  const [user] = await db
    .insert(usersTable)
    .values({
      provider: "oauth2",
      uid: String(1000 + n),
      email: `user${n}@example.com`,
      name: `User ${n}`,
      ...values,
    })
    .returning();
  return user;
}

/** A request carrying a session cookie with the given data, as the browser would send it */
async function requestWithSession(data: { userId?: number; accessToken?: string; returnTo?: string }) {
  const session = await getSession();
  if (data.userId !== undefined) session.set("userId", data.userId);
  if (data.accessToken !== undefined) session.set("accessToken", data.accessToken);
  if (data.returnTo !== undefined) session.set("returnTo", data.returnTo);
  const setCookie = await commitSession(session);
  return new Request("http://localhost/", { headers: { cookie: setCookie.split(";")[0] } });
}

async function sessionFrom(response: Response) {
  const setCookie = response.headers.get("Set-Cookie") ?? "";
  return await getSession(setCookie.split(";")[0]);
}

describe("sessionMiddleware", () => {
  async function currentUserFor(request: Request) {
    const context = new RouterContextProvider();
    context.set(dbContext, db);
    await sessionMiddleware(
      { request, context, params: {}, url: new URL(request.url), pattern: "/" },
      async () => new Response(),
    );
    return context.get(currentUserContext);
  }

  test("loads the user the session names", async () => {
    const user = await createUser();
    const current = await currentUserFor(await requestWithSession({ userId: user.id }));
    expect(current?.id).toBe(user.id);
  });

  test("no session means no current user", async () => {
    expect(await currentUserFor(new Request("http://localhost/"))).toBeNull();
  });

  test("a session naming a user who's gone means no current user", async () => {
    expect(await currentUserFor(await requestWithSession({ userId: 999999 }))).toBeNull();
  });

  test("a tampered cookie means no current user", async () => {
    const user = await createUser();
    const request = await requestWithSession({ userId: user.id });
    const cookie = request.headers.get("cookie")!;
    const tampered = new Request("http://localhost/", {
      headers: { cookie: cookie.replace(/.$/, (c) => (c === "A" ? "B" : "A")) },
    });
    expect(await currentUserFor(tampered)).toBeNull();
  });
});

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

/** Stands in for the OAuth2 flow: "authenticates" every request as the given result */
class FakeOAuth2Strategy extends Strategy<AuthResult, OAuth2Strategy.CallbackOptions> {
  constructor(private result: AuthResult) {
    super(async () => result);
  }
  async authenticate() {
    return this.result;
  }
}

function authenticatorFor(result: AuthResult) {
  return new Authenticator({ strategies: { oauth2: new FakeOAuth2Strategy(result) } });
}

describe("OAuth redirect", () => {
  const args = argsFor<Parameters<typeof oauthRedirect>[0]>();
  const result = (id: number | string, extra = {}): AuthResult => ({
    accessToken: "token-123",
    userPayload: { user: { id, email: "pat@example.com", name: "Pat", ...extra } },
  });

  function contextFor(authResult: AuthResult) {
    const context = new RouterContextProvider();
    context.set(authenticatorContext, authenticatorFor(authResult));
    context.set(dbContext, db);
    return context;
  }

  test("creates a user the first time someone signs in, and starts their session", async () => {
    const response = (await oauthRedirect(
      args(new Request("http://localhost/oauth/redirect"), {}, contextFor(result(42))),
    )) as Response;

    const user = await db.query.usersTable.findFirst();
    expect(user).toMatchObject({
      provider: "oauth2",
      uid: "42",
      email: "pat@example.com",
      name: "Pat",
      site_admin: false,
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/");
    const session = await sessionFrom(response);
    expect(session.get("userId")).toBe(user!.id);
    expect(session.get("accessToken")).toBe("token-123");
  });

  test("goes back to the page they came from", async () => {
    const request = await requestWithSession({ returnTo: "/schedules/3" });
    const response = (await oauthRedirect(args(request, {}, contextFor(result(42))))) as Response;

    expect(response.headers.get("Location")).toBe("/schedules/3");
    expect((await sessionFrom(response)).get("returnTo")).toBeUndefined();
  });

  test("signs in the existing user the next time, without making another", async () => {
    const existing = await createUser({ uid: "42" });
    const response = (await oauthRedirect(
      args(new Request("http://localhost/oauth/redirect"), {}, contextFor(result("42"))),
    )) as Response;

    expect(await db.select().from(usersTable)).toHaveLength(1);
    expect((await sessionFrom(response)).get("userId")).toBe(existing.id);
  });
});

describe("OAuth login", () => {
  test("hands the request to the OAuth2 strategy", async () => {
    const authenticator = authenticatorFor({
      accessToken: "x",
      userPayload: { user: { id: 1, email: "a@b.c", name: "A" } },
    });
    const authenticate = vi.spyOn(authenticator, "authenticate").mockRejectedValue(redirect("https://sso.example/authorize"));
    const context = new RouterContextProvider();
    context.set(authenticatorContext, authenticator);
    const request = new Request("http://localhost/oauth/login");

    await expect(
      login(argsFor<Parameters<typeof login>[0]>()(request, {}, context)),
    ).rejects.toMatchObject({ status: 302 });
    expect(authenticate).toHaveBeenCalledWith("oauth2", request);
  });

  async function returnToRememberedFor(query: string) {
    const authenticator = authenticatorFor({
      accessToken: "x",
      userPayload: { user: { id: 1, email: "a@b.c", name: "A" } },
    });
    vi.spyOn(authenticator, "authenticate").mockRejectedValue(redirect("https://sso.example/authorize"));
    const context = new RouterContextProvider();
    context.set(authenticatorContext, authenticator);
    const request = new Request(`http://localhost/oauth/login${query}`);
    const response = await login(argsFor<Parameters<typeof login>[0]>()(request, {}, context)).then(
      () => {
        throw new Error("expected a redirect");
      },
      (thrown: Response) => thrown,
    );
    return (await sessionFrom(response)).get("returnTo");
  }

  test("remembers the page to come back to", async () => {
    expect(await returnToRememberedFor("?returnTo=%2Fschedules%2F3")).toBe("/schedules/3");
  });

  test("won't remember another site", async () => {
    expect(await returnToRememberedFor("?returnTo=%2F%2Fevil.example")).toBe("/");
  });
});

describe("OAuth logout", () => {
  const args = argsFor<Parameters<typeof logout>[0]>();
  function contextWithStrategy() {
    const strategy = new DBCachedOAuth2Strategy<AuthResult>(
      {
        clientId: "id",
        clientSecret: "secret",
        redirectURI: "http://localhost/oauth/redirect",
        authorizationEndpoint: "https://sso.example/authorize",
        tokenEndpoint: "https://sso.example/token",
        scopes: [],
      },
      async () => {
        throw new Error("unused");
      },
    );
    const revokeToken = vi.spyOn(strategy, "revokeToken").mockResolvedValue();
    const context = new RouterContextProvider();
    context.set(oauth2StrategyContext, strategy);
    return { context, revokeToken };
  }

  test("revokes the access token, ends the session and goes home", async () => {
    const { context, revokeToken } = contextWithStrategy();
    const request = await requestWithSession({ userId: 1, accessToken: "token-123" });

    const response = (await logout(args(request, {}, context))) as Response;

    expect(revokeToken).toHaveBeenCalledWith("token-123");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/");
    // the cookie it sets is the expired one that clears the session
    expect(response.headers.get("Set-Cookie")).toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/);
  });

  test("with no access token there's nothing to revoke", async () => {
    const { context, revokeToken } = contextWithStrategy();
    const response = (await logout(args(new Request("http://localhost/oauth/logout"), {}, context))) as Response;
    expect(revokeToken).not.toHaveBeenCalled();
    expect(response.headers.get("Location")).toBe("/");
  });
});
