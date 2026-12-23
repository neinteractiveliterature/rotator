import { betterAuthRoute } from "@ballast-js/auth/better-auth";
import { auth } from "~/.server/auth.server";

// Better Auth's own endpoints, including the OAuth callback. Exported one at a time: React Router's build can't remove a
// destructured export from the browser bundle.
const authRoute = betterAuthRoute(auth);

export const loader = authRoute.loader;
export const action = authRoute.action;
