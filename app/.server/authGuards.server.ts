import { createAuthGuards } from "@ballast-js/auth/server";
import type { MiddlewareFunction } from "react-router";
import { authContexts, currentUserContext } from "~/contexts";

export const { requireSignedIn } = createAuthGuards(
  authContexts,
  { signInPath: (returnTo) => `/oauth/login?returnTo=${encodeURIComponent(returnTo)}` },
);

/** Goes after `requireSignedIn` */
export const requireSiteAdmin: MiddlewareFunction<Response> = async ({ context }) => {
  if (!context.get(currentUserContext)?.site_admin) {
    throw new Response("Access denied", { status: 403 });
  }
};
