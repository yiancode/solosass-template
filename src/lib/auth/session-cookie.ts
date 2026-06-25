import { createHmac } from "node:crypto";
import type { BetterAuthOptions } from "better-auth";
import { getCookies } from "better-auth/cookies";
import type { NextResponse } from "next/server";
import { authOptions } from "./index";

type CookieAttributes = ReturnType<typeof getCookies>["sessionToken"]["attributes"];

function signCookieValue(value: string, secret: string) {
  const signature = createHmac("sha256", secret).update(value).digest("base64");
  return encodeURIComponent(`${value}.${signature}`);
}

function serializeCookie(name: string, value: string, attributes: CookieAttributes) {
  const parts = [`${name}=${value}`];

  if (typeof attributes.maxAge === "number") {
    parts.push(`Max-Age=${Math.floor(attributes.maxAge)}`);
  }
  if (attributes.domain) {
    parts.push(`Domain=${attributes.domain}`);
  }
  if (attributes.path) {
    parts.push(`Path=${attributes.path}`);
  }
  if (attributes.expires) {
    parts.push(`Expires=${attributes.expires.toUTCString()}`);
  }
  if (attributes.httpOnly) {
    parts.push("HttpOnly");
  }
  if (attributes.secure) {
    parts.push("Secure");
  }
  if (attributes.sameSite) {
    const sameSite = String(attributes.sameSite);
    parts.push(`SameSite=${sameSite.charAt(0).toUpperCase()}${sameSite.slice(1)}`);
  }
  if (attributes.partitioned) {
    parts.push("Partitioned");
  }

  return parts.join("; ");
}

export function appendSessionCookie(response: NextResponse, token: string) {
  if (!authOptions.secret) {
    throw new Error("BETTER_AUTH_SECRET is required to sign session cookies");
  }

  const { sessionToken } = getCookies(authOptions as BetterAuthOptions);
  response.headers.append(
    "Set-Cookie",
    serializeCookie(
      sessionToken.name,
      signCookieValue(token, authOptions.secret),
      sessionToken.attributes
    )
  );
}
