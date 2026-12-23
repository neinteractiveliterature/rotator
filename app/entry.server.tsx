import { appServer } from "@ballast-js/app/server";
import transforms from "virtual:ballast/server";
import { errors } from "./.server/errors";

const server = appServer({ errors, transforms });

// React Router reads these by name. Take all three: `instrumentations` holds each response until the report is sent,
// before the Lambda can freeze.
export const { handleError, instrumentations, streamTimeout } = server;

export default server.handleRequest;
