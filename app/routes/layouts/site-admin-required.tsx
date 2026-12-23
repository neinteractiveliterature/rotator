import { requireSignedIn, requireSiteAdmin } from "~/.server/authGuards.server";

// Middleware rather than a loader: it also runs before the actions of the routes inside this layout, which a parent
// layout's loader doesn't
export const middleware = [requireSignedIn, requireSiteAdmin];
