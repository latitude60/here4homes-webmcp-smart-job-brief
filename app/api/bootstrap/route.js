import { bootstrapResponse } from "../../../server/sites-runtime.mjs";

export async function GET(request) {
  return bootstrapResponse(request);
}
