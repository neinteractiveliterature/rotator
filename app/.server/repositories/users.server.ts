import type { RouterContextProvider } from "react-router";
import { dbContext } from "~/contexts";
import { usersTable } from "~/db/schema";

/** The ID of the user who signs in as this OAuth2 account, creating them the first time */
export async function findOrCreateOAuthUser(
  context: Readonly<RouterContextProvider>,
  { uid, email, name }: { uid: string; email: string; name: string },
) {
  const db = context.get(dbContext);
  const existingUser = await db.query.usersTable.findFirst({
    where: (tbl, { and, eq }) => and(eq(tbl.provider, "oauth2"), eq(tbl.uid, uid)),
  });
  if (existingUser) return existingUser.id;

  const [newUser] = await db
    .insert(usersTable)
    .values({ email, name, uid, provider: "oauth2" })
    .returning({ id: usersTable.id });
  return newUser.id;
}
