import { getAuth } from "@/server/auth";
import { clerkEnabled } from "@/server/env";

const handler = (request: Request) => (clerkEnabled() ? new Response(null, { status: 404 }) : getAuth().handler(request));

export { handler as GET, handler as POST };
