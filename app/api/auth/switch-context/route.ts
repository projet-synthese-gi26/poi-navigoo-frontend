// Change d'organisation ou d'agence avec la session en cours, sans mot de passe.
// POST /api/auth/switch-context { tenantId, organizationId, agencyId }
//
// Le noyau peut répondre qu'un second facteur est exigé : la réponse porte alors
// `mfaRequired`, et le front renvoie vers le portail en `prompt=select_account`,
// qui le demandera.
import { NextRequest, NextResponse } from "next/server";
import { switchWorkContext, SsoError } from "@/lib/sso/yowauth-sso";
import { ssoConfig } from "@/lib/sso/config";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = ssoConfig();
  if (!config) return NextResponse.json({ error: "sso_indisponible" }, { status: 503 });
  const jeton = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!jeton) return NextResponse.json({ error: "session_absente" }, { status: 401 });
  const corps = (await request.json().catch(() => null)) as {
    tenantId?: string;
    organizationId?: string | null;
    agencyId?: string | null;
  } | null;
  if (!corps?.tenantId) return NextResponse.json({ error: "choix_incomplet" }, { status: 400 });

  try {
    const suite = await switchWorkContext(config, jeton, {
      tenantId: corps.tenantId,
      organizationId: corps.organizationId ?? null,
      agencyId: corps.agencyId ?? null,
    });
    return NextResponse.json(suite, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const code = e instanceof SsoError ? e.code : "echec";
    const message = e instanceof SsoError ? e.message : "Changement impossible.";
    return NextResponse.json({ error: code, message }, { status: e instanceof SsoError ? (e.status ?? 502) : 502 });
  }
}
