import { POI } from "@/types";

/** Une suggestion telle que la plateforme de carte la rend. */
export type LieuCarte = {
  label?: string;
  location?: { lat?: number; lon?: number } | null;
  category?: string | null;
  kind?: string | null;
  address?: string | null;
  ref?: string | null;
};

/** Préfixe des identifiants venus d'OpenStreetMap, jamais de notre catalogue. */
export const PREFIXE_CARTE = "osm:";

/**
 * Un lieu de la carte n'existe pas dans notre base : ni avis, ni photos, ni
 * fiche à consulter. Tout ce qui interroge le backend sur un identifiant doit
 * donc s'abstenir pour lui, sans quoi chaque sélection produit une requête
 * vouée à l'échec.
 */
export const estLieuCarte = (id?: string | null) => Boolean(id?.startsWith(PREFIXE_CARTE));

/**
 * Remet un lieu de la carte dans la forme que l'interface sait afficher. Les
 * compteurs sont à zéro parce qu'ils sont inconnus, pas parce qu'ils valent
 * zéro : l'affichage les masque pour un lieu de la carte.
 */
export function lieuVersPoi(l: LieuCarte): POI | null {
  const lat = l.location?.lat;
  const lon = l.location?.lon;
  if (typeof lat !== "number" || typeof lon !== "number") return null;

  const ref = l.ref ?? `${PREFIXE_CARTE}${lat},${lon}`;
  return {
    poi_id: ref.startsWith(PREFIXE_CARTE) ? ref : `${PREFIXE_CARTE}${ref}`,
    poi_name: l.label ?? "Lieu sans nom",
    poi_category: l.category ?? "OTHER",
    poi_type: l.kind ?? undefined,
    location: { latitude: lat, longitude: lon },
    latitude: lat,
    longitude: lon,
    address_city: l.address ?? "",
    poi_images_urls: [],
    rating: 0,
    review_count: 0,
    popularity_score: 0,
  };
}
