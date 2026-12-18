import { data } from "react-router";

// Matches every URL no other route does. The page shown is still the root's 404, but a visit to an address that isn't
// one of ours is now recorded in Sentry as `GET /*`, instead of under the home page's name (`GET /`), where it counted
// as home page traffic.
export function loader() {
  throw data(null, { status: 404 });
}
