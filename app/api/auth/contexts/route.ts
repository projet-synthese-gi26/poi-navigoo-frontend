// Organisations et agences de la personne connectée, marquées selon qu'elles
// ouvrent cette application.
// GET /api/auth/contexts  (jeton de la session dans Authorization)
import { NextRequest, NextResponse } from "next/server";
import { listWorkContexts, SsoError } from "@/lib/sso/yowauth-sso";
import { ssoConfig } from "@/lib/sso/config";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = ssoConfig();
  if (!config) return NextResponse.json({ error: "sso_indisponible" }, { status: 503 });
  const jeton = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!jeton) return NextResponse.json({ error: "session_absente" }, { status: 401 });
  try {
    return NextResponse.json(
      { contexts: await listWorkContexts(config, jeton) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    const code = e instanceof SsoError ? e.code : "echec";
    return NextResponse.json({ error: code }, { status: e instanceof SsoError ? (e.status ?? 502) : 502 });
  }
}
