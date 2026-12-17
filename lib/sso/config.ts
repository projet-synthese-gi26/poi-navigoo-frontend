// Configuration SSO du serveur (BFF). Lue dans l'environnement, jamais écrite en dur :
// le même code sert en développement et en production.
import type { PendingLogin, YowAuthSsoConfig } from "./yowauth-sso"

/** Cookie du parcours en cours : state + vérificateur PKCE. HttpOnly, il ne quitte jamais le serveur. */
export const PENDING_COOKIE = "yowpoint-sso"
/** SameSite=Lax est nécessaire : le retour depuis YowAuth est une navigation venant d'un autre site. */
export const PENDING_COOKIE_OPTIONS = {
  httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: 600,
}

export function ssoConfig(): YowAuthSsoConfig | null {
  const portalUrl = process.env.YOWAUTH_URL
  const kernelUrl = process.env.KERNEL_BASE_URL
  const clientId = process.env.KERNEL_CLIENT_ID
  const clientSecret = process.env.KERNEL_CLIENT_API_KEY
  const redirectUri = process.env.YOWAUTH_REDIRECT_URI
  if (!portalUrl || !kernelUrl || !clientId || !clientSecret || !redirectUri) return null
  return { portalUrl, kernelUrl, clientId, clientSecret, redirectUri }
}

export function encodePending(pending: PendingLogin): string {
  return Buffer.from(JSON.stringify(pending)).toString("base64url")
}

export function decodePending(raw: string | undefined): PendingLogin | null {
  if (!raw) return null
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<PendingLogin>
    return typeof value.state === "string" && typeof value.verifier === "string"
      ? { state: value.state, verifier: value.verifier } : null
  } catch { return null }
}
