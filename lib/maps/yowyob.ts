import "server-only";

import { styleYowyob } from "./style-yowyob";

/**
 * Accès à la Yowyob Location & Maps Platform (map.yowyob.com).
 *
 * Le secret reste ici : la clé de l'application cliente ne quitte jamais le
 * serveur. Le navigateur ne reçoit qu'un jeton de session de tuiles, lié au
 * domaine et valable quelques minutes, qu'il présente en `?token=` sur les
 * routes brutes.
 *
 * La plateforme tourne en mode passerelle : la clé est contrôlée en amont, qui
 * pose ensuite les en-têtes de contexte. Aucun jeton d'utilisateur n'est donc
 * requis, et aucun mot de passe ne séjourne sur le serveur.
 */

const sansSlash = (u: string) => u.replace(/\/+$/, "");

const MAPS_API = `${sansSlash(process.env.MAPS_BASE_URL ?? "https://map.yowyob.com")}/maas-api/v1`;
const CLIENT_ID = process.env.MAPS_CLIENT_ID ?? "";
const API_KEY = process.env.MAPS_API_KEY ?? "";
const ORIGIN_HOST = process.env.MAPS_ORIGIN_HOST ?? "poi-dev.yowyob.com";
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
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k as string);
  if (manquantes.length) throw new CarteNonConfiguree(manquantes);
}

type Jeton = { valeur: string; expireA: number };

let session: Jeton | null = null;
const MARGE_MS = 30_000;

const valide = (j: Jeton | null) => !!j && j.expireA - MARGE_MS > Date.now();

/** En-têtes d'un appel serveur à serveur : la clé de l'application suffit. */
async function enTetes(): Promise<Record<string, string>> {
  exigerConfiguration();
  return {
    "X-Client-Id": CLIENT_ID,
    "X-Api-Key": API_KEY,
  };
}

const MARTIN = `${(process.env.MAPS_BASE_URL ?? "https://map.yowyob.com").replace(/\/+$/, "")}/maas-martin`;

/**
 * Serveur de tuiles vectorielles : fond de carte et polices, sous son propre
 * préfixe, derrière le même contrôle de clé.
 */
export async function appelMartin(chemin: string): Promise<Response> {
  return fetch(`${MARTIN}${chemin}`, {
    headers: { "X-Client-Id": CLIENT_ID, "X-Api-Key": API_KEY },
    cache: "no-store",
  });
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
  // Le style de la plateforme tient en treize couches et ne declare ni police
  // ni icone : ses couches de texte sont inertes, la carte sort sans un nom.
  const attribution = await attributionPlateforme(vue).catch(() => "© OpenStreetMap");
  return styleYowyob(ORIGIN_HOST, attribution);
}

/** Mention des contributeurs, telle que la plateforme la declare. */
async function attributionPlateforme(vue: string): Promise<string> {
  const brut = (await stylePlateforme(vue)) as any;
  const source = Object.values(brut?.sources ?? {})[0] as any;
  return typeof source?.attribution === "string" ? source.attribution : "© OpenStreetMap";
}

async function stylePlateforme(vue: string): Promise<unknown> {
  const r = await appelCarte(`/tiles/styles/${themeDeLaPlateforme(vue)}`);
  if (!r.ok) {
    throw new Error(`Style « ${vue} » indisponible (${r.status})`);
  }
  const corps = await r.json();
  const enveloppe = corps?.data ?? corps;
  // La plateforme rend une enveloppe versionnee dont le style tient dans
  // `styleJson`, sous forme de chaine, et dont les tuiles sont des chemins
  // relatifs a son API.
  const style =
    typeof enveloppe?.styleJson === "string" ? JSON.parse(enveloppe.styleJson) : enveloppe;
  const { valeur } = await sessionDeTuiles();
  return avecJeton(style, valeur);
}

/** Ajoute le jeton de session à toute URL de tuiles portée par le style. */
function avecJeton(style: any, jeton: string): any {
  // Chemin relatif de la plateforme : on le route vers notre relais, qui
  // porte le jeton lui-meme. URL absolue : on y appose le jeton.
  const prefixe = /^(?:https?:\/\/[^/]+)?\/maas-api\/v1\/tiles\/tilesets\//;
  const marque = (u: unknown) => {
    if (typeof u !== "string") return u;
    // Absolue, et non relative : dans son worker, MapLibre construit un objet
    // URL sans base, et un chemin seul y leve une erreur. La carte restait
    // alors vide, sans qu une seule tuile soit demandee.
    if (prefixe.test(u)) return u.replace(prefixe, `https://${ORIGIN_HOST}/api/map/tiles/`);
    return /^https?:\/\//.test(u)
      ? `${u}${u.includes("?") ? "&" : "?"}token=${encodeURIComponent(jeton)}`
      : u;
  };

  for (const source of Object.values(style?.sources ?? {}) as any[]) {
    if (Array.isArray(source?.tiles)) source.tiles = source.tiles.map(marque);
    if (typeof source?.url === "string") source.url = marque(source.url);
  }
  if (typeof style?.sprite === "string") style.sprite = marque(style.sprite);
  if (typeof style?.glyphs === "string") style.glyphs = marque(style.glyphs);
  return style;
}
