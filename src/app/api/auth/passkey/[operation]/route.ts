import { currentAccount, identity } from "@/lib/auth";
import { isSameOriginWrite } from "@/lib/request";

type Params = { params: Promise<{ operation: string }> };

async function handle(request: Request, context: Params) {
  const { operation } = await context.params;
  const register = operation === "generate-register-options" || operation === "verify-registration";
  const authenticate =
    operation === "generate-authenticate-options" || operation === "verify-authentication";
  if (!register && !authenticate) return new Response(null, { status: 404 });
  if (request.method !== (operation.startsWith("generate-") ? "GET" : "POST")) {
    return new Response(null, { status: 405 });
  }
  if (request.method === "POST" && !isSameOriginWrite(request.headers)) {
    return Response.json({ message: "Invalid request origin." }, { status: 403 });
  }
  try {
    if (register && (await currentAccount())?.profile?.status !== "approved") {
      return Response.json({ message: "Approved membership required." }, { status: 403 });
    }
    const response = await identity().handler(request);
    if (response.status < 500) return response;
  } catch {
    // Keep internal errors out of the public authentication response.
  }
  return Response.json({ message: "Passkeys are temporarily unavailable." }, { status: 503 });
}

export { handle as GET, handle as POST };
