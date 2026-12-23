import { redirectWithCookies } from "@ballast-js/auth/server";
import { auth } from "~/.server/auth.server";
import type { Route } from "./+types/logout";

export async function loader({ request }: Route.LoaderArgs) {
  const response = await auth.api.signOut({ headers: request.headers, asResponse: true });
  return redirectWithCookies("/", response);
}
