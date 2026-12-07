import { currentAccount, identity } from "@/lib/auth";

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
  if (register && (await currentAccount())?.profile?.status !== "approved") {
    return Response.json({ message: "Approved membership required." }, { status: 403 });
  }
  return identity().handler(request);
}

export { handle as GET, handle as POST };
