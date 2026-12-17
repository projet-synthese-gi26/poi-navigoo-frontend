// Retour du SSO : échange du code contre les jetons, côté serveur, avec la clé du front et le
// vérificateur PKCE. Renvoie au navigateur la même session qu'une connexion locale.
// POST /api/auth/sso/callback { code, state }
import { NextRequest, NextResponse } from "next/server"
import { handleCallback, SsoError } from "@/lib/sso/yowauth-sso"
import { decodePending, PENDING_COOKIE, ssoConfig } from "@/lib/sso/config"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const config = ssoConfig()
  if (!config) return NextResponse.json({ error: "sso_indisponible" }, { status: 503 })
  const body = await request.json().catch(() => null) as { code?: string; state?: string } | null
  const pending = decodePending(request.cookies.get(PENDING_COOKIE)?.value)
  const params = new URLSearchParams()
  if (body?.code) params.set("code", body.code)
  if (body?.state) params.set("state", body.state)

  try {
    const tokens = await handleCallback(config, params, pending)
    // Le profil (avec ses organisations) tel que la connexion locale le reçoit.
    const me = await fetch(`${config.kernelUrl}/api/users/me`, {
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        "X-Client-Id": config.clientId,
        "X-Api-Key": config.clientSecret,
        "X-Tenant-Id": tokens.tenantId,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    const envelope = await me.json().catch(() => null) as { data?: Record<string, unknown> } | null
    if (!me.ok || !envelope?.data) throw new SsoError("profil_indisponible", "Profil indisponible.", me.status)
    const profile = envelope.data
    const response = NextResponse.json({
      profile: {
        id: String(profile.id ?? tokens.userId),
        username: String(profile.username ?? ""),
        email: String(profile.email ?? ""),
        accountType: typeof profile.accountType === "string" ? profile.accountType : undefined,
        tenantId: tokens.tenantId,
        organizationId: tokens.organizationId,
        organizations: profile.organizations,
      },
      session: {
        accessToken: tokens.accessToken,
        tenantId: tokens.tenantId,
        organizationId: tokens.organizationId,
        agencyId: tokens.agencyId ?? null,
        userId: tokens.userId,
        username: String(profile.username ?? ""),
        email: String(profile.email ?? ""),
        refreshToken: tokens.refreshToken,
        refreshExpiresAt: tokens.refreshExpiresIn
          ? new Date(Date.now() + tokens.refreshExpiresIn * 1000).toISOString() : null,
      },
    }, { headers: { "Cache-Control": "no-store" } })
    response.cookies.delete(PENDING_COOKIE)
    return response
  } catch (erreur) {
    const code = erreur instanceof SsoError ? erreur.code : "echec"
    console.error("[sso] échec du retour", code, erreur instanceof SsoError ? erreur.status : "")
    const response = NextResponse.json({ error: code }, { status: 400 })
    response.cookies.delete(PENDING_COOKIE)
    return response
  }
}
