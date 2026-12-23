import { safeReturnTo } from "@ballast-js/auth";
import { redirectWithCookies } from "@ballast-js/auth/server";
import { auth, INTERCODE_PROVIDER_ID } from "~/.server/auth.server";
import type { Route } from "./+types/login";

export async function loader({ request }: Route.LoaderArgs) {
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get("returnTo"));
  const response = await auth.api.signInSocial({
    body: { provider: INTERCODE_PROVIDER_ID, callbackURL: returnTo },
    headers: request.headers,
    asResponse: true,
  });
  const { url } = (await response.json()) as { url?: string };
  if (!url) throw new Response("Could not start signing in", { status: 502 });

  return redirectWithCookies(url, response);
}
