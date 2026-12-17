// Fin de session SSO : après la déconnexion locale, ferme aussi la session YowAuth, sans quoi le
// prochain clic sur « Connexion » reconnecterait la personne en silence.
// GET /api/auth/sso/logout
import { NextResponse } from "next/server"
import { logoutUrl } from "@/lib/sso/yowauth-sso"
import { ssoConfig } from "@/lib/sso/config"

export const dynamic = "force-dynamic"

export function GET() {
  const config = ssoConfig()
  // Sans configuration, simple retour local (redirection relative : l'URL de la requête peut porter
  // l'adresse interne du conteneur derrière le proxy).
  if (!config) return new NextResponse(null, { status: 302, headers: { Location: "/" } })
  const retour = new URL("/", new URL(config.redirectUri).origin).toString()
  return NextResponse.redirect(logoutUrl(config, retour))
}
