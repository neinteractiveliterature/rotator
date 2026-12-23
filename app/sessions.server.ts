import { createCookieSessionStorage } from "react-router";
import { env } from "~/.server/env";

type SessionData = {
  userId: number;
  accessToken: string;
  /** The page to go back to after signing in */
  returnTo: string;
};

type SessionFlashData = {
  error: string;
};

const { getSession, commitSession, destroySession } =
  createCookieSessionStorage<SessionData, SessionFlashData>({
    cookie: {
      name: "__session",

      httpOnly: true,
      // maxAge: 60,
      path: "/",
      sameSite: "lax",
      secrets: [env().SECRET_KEY_BASE!],
      secure: true,
    },
  });

export { getSession, commitSession, destroySession };
