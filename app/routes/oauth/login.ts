import { safeReturnTo } from "@ballast-js/auth";
import { authenticatorContext } from "~/contexts";
import { commitSession, getSession } from "~/sessions.server";
import type { Route } from "./+types/login";

export async function loader({ request, context }: Route.ActionArgs) {
  const authenticator = context.get(authenticatorContext);
  try {
    await authenticator.authenticate("oauth2", request);
  } catch (response) {
    // It redirects to the provider by throwing the response. Remember where to come back to.
    if (response instanceof Response) {
      const session = await getSession(request.headers.get("cookie"));
      session.set("returnTo", safeReturnTo(new URL(request.url).searchParams.get("returnTo")));
      response.headers.append("Set-Cookie", await commitSession(session));
    }
    throw response;
  }
}
