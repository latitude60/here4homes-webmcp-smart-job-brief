import { submitResponse } from "../../../server/sites-runtime.mjs";

export async function POST(request) {
  return submitResponse(request);
}
