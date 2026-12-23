import { authSessionMiddleware, type SessionSource } from "@ballast-js/auth/server";
import { currentUserContext, dbContext, sessionContext, type Session } from "~/contexts";
import { getSession } from "~/sessions.server";

const sessions: SessionSource<{ session: Session }> = {
  async read(request) {
    const session = await getSession(request.headers.get("cookie"));
    const userId = session.get("userId");
    return { identity: userId ? { session: { userId } } : null, setCookies: [] };
  },
};

/** Sets the signed-in user on every request. Goes on the root route, after the middleware that sets `dbContext`. */
export const sessionMiddleware = authSessionMiddleware(
  { userContext: currentUserContext, sessionContext },
  {
    sessions,
    loadUser: async ({ session }, { context }) =>
      (await context.get(dbContext).query.usersTable.findFirst({
        where: (tbl, { eq }) => eq(tbl.id, session.userId),
      })) ?? null,
  },
);
