import "server-only";
import { USER_COOKIE } from "./auth";

export function userSessionCookie(token: string) {
  return {
    name: USER_COOKIE,
    value: token,
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    },
  };
}
