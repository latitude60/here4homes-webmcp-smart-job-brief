import indexHtml from "../public/index.html?raw";
import { publicSecurityHeaders } from "../server/security-headers.mjs";

const documentHeaders = {
  ...publicSecurityHeaders,
  "Cache-Control": "no-cache",
  "Content-Type": "text/html; charset=utf-8",
};

export function GET() {
  return new Response(indexHtml, { status: 200, headers: documentHeaders });
}

export function HEAD() {
  return new Response(null, { status: 200, headers: documentHeaders });
}
