import { NextResponse } from "next/server";
import { publicSecurityHeaders } from "./server/security-headers.mjs";

export function proxy() {
  const response = NextResponse.next();
  for (const [name, value] of Object.entries(publicSecurityHeaders)) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
