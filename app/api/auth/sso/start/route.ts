// Départ du SSO : boutons « Connexion » et « Créer un compte ».
// GET /api/auth/sso/start[?prompt=create|login|select_account][&organization_id=…&agency_id=…]
// select_account : Yowyob montre le choix de l'organisation et de l'agence (changer d'organisation).
// organization_id / agency_id : ouvrir directement celles-ci si la personne y a accès.
import { NextRequest, NextResponse } from "next/server"
import { startLogin } from "@/lib/sso/yowauth-sso"
import { encodePending, PENDING_COOKIE, PENDING_COOKIE_OPTIONS, ssoConfig } from "@/lib/sso/config"

export const dynamic = "force-dynamic"

export function GET(request: NextRequest) {
  const config = ssoConfig()
  if (!config) {
    console.error("[sso] configuration incomplète : YOWAUTH_URL, YOWAUTH_REDIRECT_URI, KERNEL_BASE_URL, KERNEL_CLIENT_ID, KERNEL_CLIENT_API_KEY")
    // Redirection relative : derrière le proxy, l'URL de la requête peut porter l'adresse interne.
    return new NextResponse(null, { status: 302, headers: { Location: "/?erreur=sso-indisponible" } })
  }
  const demande = request.nextUrl.searchParams.get("prompt")
  const prompt = demande === "create" || demande === "login" || demande === "select_account" ? demande : undefined
  const organizationId = uuid(request.nextUrl.searchParams.get("organization_id"))
  const agencyId = uuid(request.nextUrl.searchParams.get("agency_id"))
  const { url, pending } = startLogin(config, { prompt, organizationId, agencyId })
  const response = NextResponse.redirect(url)
  response.cookies.set(PENDING_COOKIE, encodePending(pending), PENDING_COOKIE_OPTIONS)
  response.headers.set("Cache-Control", "no-store")
  return response
}

function uuid(value: string | null): string | undefined {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : undefined
}
