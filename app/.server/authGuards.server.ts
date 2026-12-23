import { createAuthGuards } from "@ballast-js/auth/server";
import type { MiddlewareFunction } from "react-router";
import { currentUserContext, sessionContext } from "~/contexts";

export const { requireSignedIn } = createAuthGuards(
  { userContext: currentUserContext, sessionContext },
  { signInPath: (returnTo) => `/oauth/login?returnTo=${encodeURIComponent(returnTo)}` },
);

/** Goes after `requireSignedIn` */
export const requireSiteAdmin: MiddlewareFunction<Response> = async ({ context }) => {
  if (!context.get(currentUserContext)?.site_admin) {
    throw new Response("Access denied", { status: 403 });
  }
};
