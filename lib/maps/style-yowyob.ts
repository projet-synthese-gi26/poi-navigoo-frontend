import "server-only";

/**
 * Style de carte Yowyob.
 *
 * La plateforme sert un style de treize couches, sans police ni icône : aucune
 * étiquette ne peut s'y afficher, pas un nom de rue ni de ville. Celui-ci part
 * du même jeu de tuiles — le schéma OpenMapTiles, bien plus riche que ce que
 * ces treize couches exploitent — et en tire une carte complète : relief du
 * bâti, hiérarchie routière, limites, et toute la toponymie.
 *
 * Les couleurs visent la lisibilité avant l'effet : un fond proche du papier,
 * une eau sourde, une végétation désaturée, et le réseau routier en blanc sur
 * liseré gris, dont seules les voies rapides s'écartent en ambre.
 */

type Couche = Record<string, unknown>;

const PAPIER = "#f6f5f1";
const EAU = "#a7c9dd";
const EAU_TRAIT = "#8fb6cc";
const VERT = "#dbe7cd";
const VERT_FONCE = "#c8dab6";
const SABLE = "#ece7db";
const BATI = "#e4ded2";
const BATI_TRAIT = "#d5cdbd";
const VOIE = "#ffffff";
const LISERE = "#d9d4c9";
const RAPIDE = "#f3c677";
const RAPIDE_LISERE = "#dca64a";
const RAIL = "#cfc8bb";
const LIMITE = "#b9b2a4";
const TEXTE = "#45413a";
const TEXTE_PALE = "#6f6a5f";
const HALO = "#f8f7f4";

const REGULIER = ["Noto Sans Regular"];
const GRAS = ["Noto Sans Bold"];
const ITALIQUE = ["Noto Sans Italic"];

/** Épaisseur d'une voie, interpolée par niveau de zoom. */
const largeur = (paliers: [number, number][]): unknown => [
  "interpolate",
  ["exponential", 1.4],
  ["zoom"],
  ...paliers.flat(),
];

/** Une classe de voie : liseré dessous, remplissage dessus. */
function voie(
  id: string,
  filtre: unknown[],
  paliers: [number, number][],
  couleur = VOIE,
  liseré = LISERE,
  zoomMin = 5,
): Couche[] {
  const elargi = paliers.map(([z, w]) => [z, w + Math.max(1, w * 0.35)] as [number, number]);
  return [
    {
      id: `${id}-liseré`,
      type: "line",
      source: "base",
      "source-layer": "transportation",
      filter: filtre,
      minzoom: zoomMin,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": liseré, "line-width": largeur(elargi) },
    },
    {
      id,
      type: "line",
      source: "base",
      "source-layer": "transportation",
      filter: filtre,
      minzoom: zoomMin,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": couleur, "line-width": largeur(paliers) },
    },
  ];
}


/**
 * Pictogramme d'un point d'intérêt, d'après sa classe OpenStreetMap. Les
 * classes non couvertes retombent sur un repère neutre, dessiné en cercle.
 */
const PICTO: unknown = [
  "match",
  ["get", "class"],
  ["restaurant", "fast_food", "cafe", "bar", "pub", "ice_cream"], "restaurant",
  ["lodging", "hotel"], "hotel",
  ["pharmacy"], "pharmacie",
  ["hospital", "doctors", "clinic", "dentist"], "hopital",
  ["school", "college", "university", "kindergarten", "library"], "ecole",
  ["bank", "atm"], "banque",
  ["fuel", "charging_station"], "essence",
  ["grocery", "marketplace", "shop", "supermarket", "convenience"], "marche",
  ["bus", "railway", "airport", "ferry_terminal", "taxi"], "transport",
  ["place_of_worship"], "culte",
  ["stadium", "pitch", "swimming_pool", "sports_centre"], "sport",
  ["park", "garden", "playground"], "parc",
  ["police", "fire_station"], "police",
  ["post_office", "post_box"], "poste",
  "",
];

function couches(): Couche[] {
  return [
    { id: "fond", type: "background", paint: { "background-color": PAPIER } },

    // --- Couverture du sol -------------------------------------------------
    {
      id: "sable",
      type: "fill",
      source: "base",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["sand", "rock"]]],
      paint: { "fill-color": SABLE },
    },
    {
      id: "vegetation",
      type: "fill",
      source: "base",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["wood", "grass", "farmland", "scrub"]]],
      paint: {
        "fill-color": VERT,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 10, 0.85],
      },
    },
    {
      id: "parcs",
      type: "fill",
      source: "base",
      "source-layer": "park",
      paint: { "fill-color": VERT_FONCE, "fill-opacity": 0.55 },
    },
    {
      id: "residentiel",
      type: "fill",
      source: "base",
      "source-layer": "landuse",
      filter: ["in", ["get", "class"], ["literal", ["residential", "suburb", "neighbourhood"]]],
      minzoom: 9,
      paint: { "fill-color": "#efece4", "fill-opacity": 0.7 },
    },
    {
      id: "equipements",
      type: "fill",
      source: "base",
      "source-layer": "landuse",
      filter: ["in", ["get", "class"], ["literal", ["hospital", "school", "university", "stadium"]]],
      minzoom: 11,
      paint: { "fill-color": "#e9e2e7", "fill-opacity": 0.8 },
    },

    // --- Eau ---------------------------------------------------------------
    {
      id: "eau",
      type: "fill",
      source: "base",
      "source-layer": "water",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": EAU },
    },
    {
      id: "cours-d-eau",
      type: "line",
      source: "base",
      "source-layer": "waterway",
      minzoom: 8,
      paint: {
        "line-color": EAU_TRAIT,
        "line-width": largeur([
          [8, 0.6],
          [14, 1.8],
          [18, 4],
        ]),
      },
    },

    // --- Réseau ferré ------------------------------------------------------
    {
      id: "rail",
      type: "line",
      source: "base",
      "source-layer": "transportation",
      filter: ["==", ["get", "class"], "rail"],
      minzoom: 9,
      paint: {
        "line-color": RAIL,
        "line-width": largeur([
          [9, 0.7],
          [16, 2.4],
        ]),
        "line-dasharray": [3, 2],
      },
    },

    // --- Voirie, du plus discret au plus marquant --------------------------
    ...voie("chemins", ["in", ["get", "class"], ["literal", ["path", "track"]]], [
      [14, 0.6],
      [18, 2.2],
    ], "#efe9dc", "#e2dacb", 14),
    ...voie("desserte", ["in", ["get", "class"], ["literal", ["service", "minor"]]], [
      [12, 0.8],
      [16, 3],
      [20, 14],
    ], VOIE, LISERE, 12),
    ...voie("tertiaire", ["==", ["get", "class"], "tertiary"], [
      [10, 0.9],
      [16, 5],
      [20, 20],
    ], VOIE, LISERE, 10),
    ...voie("secondaire", ["==", ["get", "class"], "secondary"], [
      [8, 1],
      [16, 7],
      [20, 26],
    ], VOIE, LISERE, 8),
    ...voie("primaire", ["==", ["get", "class"], "primary"], [
      [7, 1.2],
      [16, 9],
      [20, 30],
    ], VOIE, LISERE, 7),
    ...voie("nationale", ["==", ["get", "class"], "trunk"], [
      [6, 1.4],
      [16, 10],
      [20, 32],
    ], RAPIDE, RAPIDE_LISERE, 6),
    ...voie("voie-rapide", ["==", ["get", "class"], "motorway"], [
      [5, 1.6],
      [16, 12],
      [20, 36],
    ], RAPIDE, RAPIDE_LISERE, 5),

    // --- Bâti --------------------------------------------------------------
    {
      id: "bati",
      type: "fill",
      source: "base",
      "source-layer": "building",
      minzoom: 13,
      maxzoom: 15,
      paint: {
        "fill-color": BATI,
        "fill-outline-color": BATI_TRAIT,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0, 14, 0.9],
      },
    },
    {
      // Au-delà du zoom 15, le bâti se relève : une ville se lit mieux en volume.
      id: "bati-releve",
      type: "fill-extrusion",
      source: "base",
      "source-layer": "building",
      minzoom: 15,
      paint: {
        "fill-extrusion-color": BATI,
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.85,
        "fill-extrusion-vertical-gradient": true,
      },
    },

    // --- Limites -----------------------------------------------------------
    {
      id: "limites-pays",
      type: "line",
      source: "base",
      "source-layer": "boundary",
      filter: ["<=", ["get", "admin_level"], 2],
      paint: {
        "line-color": LIMITE,
        "line-width": largeur([
          [3, 0.7],
          [10, 2.2],
        ]),
        "line-dasharray": [4, 2],
      },
    },
    {
      id: "limites-regions",
      type: "line",
      source: "base",
      "source-layer": "boundary",
      filter: ["all", [">", ["get", "admin_level"], 2], ["<=", ["get", "admin_level"], 4]],
      minzoom: 6,
      paint: { "line-color": LIMITE, "line-width": 0.8, "line-dasharray": [2, 2], "line-opacity": 0.7 },
    },

    // --- Toponymie ----------------------------------------------------------
    {
      id: "noms-eau",
      type: "symbol",
      source: "base",
      "source-layer": "water_name",
      minzoom: 9,
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": ITALIQUE,
        "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10, 16, 14],
        "symbol-placement": "line",
      },
      paint: { "text-color": "#4a6b80", "text-halo-color": HALO, "text-halo-width": 1.2 },
    },
    {
      id: "noms-rues",
      type: "symbol",
      source: "base",
      "source-layer": "transportation_name",
      minzoom: 14,
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": REGULIER,
        "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 19, 14],
        "symbol-placement": "line",
        "text-rotation-alignment": "map",
      },
      paint: { "text-color": TEXTE_PALE, "text-halo-color": HALO, "text-halo-width": 1.6 },
    },
    {
      // Un repère neutre pour tout point d'intérêt, sous le pictogramme : les
      // classes que la planche ne couvre pas restent ainsi visibles.
      id: "reperes-interet",
      type: "circle",
      source: "base",
      "source-layer": "poi",
      minzoom: 15,
      filter: ["<=", ["coalesce", ["get", "rank"], 99], 16],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 2, 18, 3.5],
        "circle-color": "#8a8276",
        "circle-stroke-color": HALO,
        "circle-stroke-width": 1,
      },
    },
    {
      id: "points-interet",
      type: "symbol",
      source: "base",
      "source-layer": "poi",
      minzoom: 15,
      filter: ["<=", ["coalesce", ["get", "rank"], 99], 16],
      layout: {
        "icon-image": PICTO,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 15, 0.8, 18, 1],
        "icon-anchor": "bottom",
        "icon-allow-overlap": false,
        "text-field": ["step", ["zoom"], "", 16, ["coalesce", ["get", "name:fr"], ["get", "name"]]],
        "text-font": REGULIER,
        "text-size": 11,
        "text-anchor": "top",
        "text-offset": [0, 0.5],
        "text-max-width": 9,
        "text-optional": true,
      },
      paint: { "text-color": TEXTE_PALE, "text-halo-color": HALO, "text-halo-width": 1.4 },
    },
    {
      id: "quartiers",
      type: "symbol",
      source: "base",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["suburb", "neighbourhood", "quarter"]]],
      minzoom: 13,
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": REGULIER,
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 14],
        "text-letter-spacing": 0.08,
        "text-transform": "uppercase",
      },
      paint: { "text-color": TEXTE_PALE, "text-halo-color": HALO, "text-halo-width": 1.6 },
    },
    {
      id: "villages",
      type: "symbol",
      source: "base",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["village", "hamlet", "isolated_dwelling"]]],
      minzoom: 11,
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": REGULIER,
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 16, 13],
      },
      paint: { "text-color": TEXTE, "text-halo-color": HALO, "text-halo-width": 1.6 },
    },
    {
      id: "villes",
      type: "symbol",
      source: "base",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": GRAS,
        // La taille suit le rang : une capitale ne s'annonce pas comme un chef-lieu.
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          4, ["case", ["<=", ["coalesce", ["get", "rank"], 10], 3], 13, 10],
          10, ["case", ["<=", ["coalesce", ["get", "rank"], 10], 3], 20, 15],
          14, ["case", ["<=", ["coalesce", ["get", "rank"], 10], 3], 26, 18],
        ],
        "text-max-width": 8,
      },
      paint: { "text-color": TEXTE, "text-halo-color": HALO, "text-halo-width": 2 },
    },
    {
      id: "pays",
      type: "symbol",
      source: "base",
      "source-layer": "place",
      filter: ["==", ["get", "class"], "country"],
      maxzoom: 8,
      layout: {
        "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]],
        "text-font": GRAS,
        "text-size": ["interpolate", ["linear"], ["zoom"], 2, 11, 6, 17],
        "text-letter-spacing": 0.12,
        "text-transform": "uppercase",
      },
      paint: { "text-color": "#6b6459", "text-halo-color": HALO, "text-halo-width": 1.8 },
    },
  ];
}

/** Style complet, tuiles et polices servies par nos relais. */
export function styleYowyob(hote: string, attribution: string): Record<string, unknown> {
  return {
    version: 8,
    name: "Yowyob",
    // Absolues : dans son worker, MapLibre construit un objet URL sans base, et
    // un chemin seul y lève une erreur — la carte reste alors vide.
    glyphs: `https://${hote}/api/map/fonts/{fontstack}/{range}.pbf`,
    sprite: `https://${hote}/api/map/sprite/sprites`,
    sources: {
      base: {
        type: "vector",
        tiles: [`https://${hote}/api/map/tiles/basemap/{z}/{x}/{y}`],
        maxzoom: 14,
        attribution,
      },
    },
    layers: couches(),
  };
}
