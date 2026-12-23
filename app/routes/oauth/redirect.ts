import { safeReturnTo } from "@ballast-js/auth";
import { findOrCreateOAuthUser } from "~/.server/repositories/users.server";
import type { Route } from "./+types/redirect";
import { redirect } from "react-router";
import { commitSession, getSession } from "~/sessions.server";
import { authenticatorContext } from "~/contexts";

export async function loader({ request, context }: Route.LoaderArgs) {
  const authenticator = context.get(authenticatorContext);
  const { userPayload, accessToken } = await authenticator.authenticate(
    "oauth2",
    request
  );

  const userId = await findOrCreateOAuthUser(context, {
    uid: userPayload.user.id.toString(),
    email: userPayload.user.email,
    name: userPayload.user.name,
  });

  const session = await getSession(request.headers.get("cookie"));
  session.set("accessToken", accessToken);
  session.set("userId", userId);
  const returnTo = safeReturnTo(session.get("returnTo"));
  session.unset("returnTo");

  return redirect(returnTo, {
    headers: {
      "Set-Cookie": await commitSession(session),
    },
  });
}
