import { postcodeResponse } from "../../../../server/sites-runtime.mjs";

export async function POST(request) {
  return postcodeResponse(request);
}
