import "server-only";

/**
 * Accès à la Yowyob Location & Maps Platform (map.yowyob.com).
 *
 * Les secrets restent ici : la clé de l'application cliente du noyau et les
 * identifiants du compte de service ne quittent jamais le serveur. Le
 * navigateur ne reçoit qu'un jeton de session de tuiles, lié au domaine et
 * valable quelques minutes, qu'il présente en `?token=` sur les routes brutes.
 */

const sansSlash = (u: string) => u.replace(/\/+$/, "");

const MAPS_API = `${sansSlash(process.env.MAPS_BASE_URL ?? "https://map.yowyob.com")}/maas-api/v1`;
const KERNEL_API = sansSlash(
  process.env.KERNEL_API_URL ?? "https://kernel-core-dev.yowyob.com/kernel-api",
);
const CLIENT_ID = process.env.MAPS_CLIENT_ID ?? "";
const API_KEY = process.env.MAPS_API_KEY ?? "";
const PRINCIPAL = process.env.MAPS_SERVICE_PRINCIPAL ?? "";
const PASSWORD = process.env.MAPS_SERVICE_PASSWORD ?? "";
const ORIGIN_HOST = process.env.MAPS_ORIGIN_HOST ?? "yowpoint.yowyob.com";
const TILESET_IDS = (process.env.MAPS_TILESET_IDS ?? "base")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** Levée quand une variable manque : la carte doit le dire, pas échouer en silence. */
export class CarteNonConfiguree extends Error {
  constructor(manquantes: string[]) {
    super(`Carte Yowyob non configurée : ${manquantes.join(", ")}`);
    this.name = "CarteNonConfiguree";
  }
}

function exigerConfiguration() {
  const manquantes = [
    ["MAPS_CLIENT_ID", CLIENT_ID],
    ["MAPS_API_KEY", API_KEY],
    ["MAPS_SERVICE_PRINCIPAL", PRINCIPAL],
    ["MAPS_SERVICE_PASSWORD", PASSWORD],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k as string);
  if (manquantes.length) throw new CarteNonConfiguree(manquantes);
}

type Jeton = { valeur: string; expireA: number };

let jetonNoyau: Jeton | null = null;
let session: Jeton | null = null;
const MARGE_MS = 30_000;

const valide = (j: Jeton | null) => !!j && j.expireA - MARGE_MS > Date.now();

/**
 * Jeton du compte de service. MAAS n'accepte pas d'identité purement
 * applicative : il exige le JWT d'un utilisateur du noyau, d'où ce compte
 * dédié dont le mot de passe vit dans l'environnement du serveur.
 */
async function jetonDeService(): Promise<string> {
  exigerConfiguration();
  if (valide(jetonNoyau)) return jetonNoyau!.valeur;

  const r = await fetch(`${KERNEL_API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ principal: PRINCIPAL, password: PASSWORD }),
    cache: "no-store",
  });
  if (!r.ok) {
    throw new Error(`Connexion du compte de service refusée par le noyau (${r.status})`);
  }
  const corps = await r.json();
  const d = corps?.data ?? corps;
  const acces: string | undefined = d?.accessToken ?? d?.access_token ?? d?.token;
  if (!acces) throw new Error("Le noyau n'a pas renvoyé de jeton d'accès");

  const secondes = Number(d?.expiresIn ?? d?.expires_in ?? 900);
  jetonNoyau = { valeur: acces, expireA: Date.now() + secondes * 1000 };
  return acces;
}

/** En-têtes d'un appel serveur à serveur : clé de l'application + jeton de service. */
async function enTetes(): Promise<Record<string, string>> {
  return {
    "X-Client-Id": CLIENT_ID,
    "X-Api-Key": API_KEY,
    Authorization: `Bearer ${await jetonDeService()}`,
  };
}

export async function appelCarte(chemin: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${MAPS_API}${chemin}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), ...(await enTetes()) },
    cache: "no-store",
  });
}

/**
 * Jeton de session de tuiles, le seul élément transmis au navigateur. Il est
 * lié à l'hôte d'origine et expire : un jeton capté ailleurs ne sert à rien.
 */
export async function sessionDeTuiles(): Promise<Jeton> {
  if (valide(session)) return session!;

  const r = await appelCarte("/tiles/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      originHost: ORIGIN_HOST,
      tileSetIds: TILESET_IDS,
      includeTerrain: false,
    }),
  });
  if (!r.ok) {
    throw new Error(`Session de tuiles refusée (${r.status}) : ${(await r.text()).slice(0, 200)}`);
  }
  const corps = await r.json();
  const d = corps?.data ?? corps;
  if (!d?.token) throw new Error("La plateforme n'a pas renvoyé de jeton de session");

  const expireA = d.expiresAt ? Date.parse(d.expiresAt) : Date.now() + 300_000;
  session = { valeur: d.token, expireA };
  return session;
}

/** Les deux vues offertes par le front, rapportées aux thèmes de la plateforme. */
const THEMES: Record<string, string> = { "streets-v2": "LIGHT", hybrid: "DARK", light: "LIGHT", dark: "DARK" };

export const themeDeLaPlateforme = (vue: string) => THEMES[vue] ?? "LIGHT";

/**
 * Style MapLibre prêt pour le navigateur : les URL de tuiles y portent déjà le
 * jeton de session, de sorte que le navigateur parle directement à la
 * plateforme sans jamais voir la clé.
 */
export async function styleDeCarte(vue: string): Promise<unknown> {
  const r = await appelCarte(`/tiles/styles/${themeDeLaPlateforme(vue)}`);
  if (!r.ok) {
    throw new Error(`Style « ${vue} » indisponible (${r.status})`);
  }
  const corps = await r.json();
  const style = corps?.data ?? corps;
  const { valeur } = await sessionDeTuiles();
  return avecJeton(style, valeur);
}

/** Ajoute le jeton de session à toute URL de tuiles portée par le style. */
function avecJeton(style: any, jeton: string): any {
  const marque = (u: string) =>
    typeof u === "string" && /^https?:\/\//.test(u)
      ? `${u}${u.includes("?") ? "&" : "?"}token=${encodeURIComponent(jeton)}`
      : u;

  for (const source of Object.values(style?.sources ?? {}) as any[]) {
    if (Array.isArray(source?.tiles)) source.tiles = source.tiles.map(marque);
    if (typeof source?.url === "string") source.url = marque(source.url);
  }
  if (typeof style?.sprite === "string") style.sprite = marque(style.sprite);
  if (typeof style?.glyphs === "string") style.glyphs = marque(style.glyphs);
  return style;
}
