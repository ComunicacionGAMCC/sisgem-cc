import { HEALTH_SUPABASE_PUBLISHABLE_KEY, HEALTH_SUPABASE_URL } from "../../../../../db/access-control";
import { forwardAccessRequest } from "../../../../../lib/access-transport-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
async function transport(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forwardAccessRequest(request, (await params).path, { upstreamUrl: HEALTH_SUPABASE_URL, publishableKey: HEALTH_SUPABASE_PUBLISHABLE_KEY });
}
export { transport as GET, transport as POST, transport as PUT, transport as DELETE };
