import { defineAuthOptions } from "@ballast-js/auth/plugin";
import { authContexts } from "~/contexts";
import { auth } from "~/.server/auth.server";
import { db } from "~/.server/db/connection";
import { env } from "~/.server/env";

// What the auth() plugin in ballast.config.ts loads the session with
export default defineAuthOptions({
  contexts: authContexts,
  auth,
  secret: env().BETTER_AUTH_SECRET!,
  loadUser: async ({ user }) =>
    (await db.query.usersTable.findFirst({
      // Better Auth gives IDs as strings
      where: (tbl, { eq }) => eq(tbl.id, Number(user.id)),
    })) ?? null,
});
