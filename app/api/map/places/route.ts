import { NextRequest, NextResponse } from "next/server";
import { appelCarte, CarteNonConfiguree } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/**
 * Recherche dans les lieux de la carte, par-dessus le catalogue maison. La clé
 * d'application ne quitte jamais le serveur : c'est tout l'objet de ce relais.
 *
 * `suggestion=1` demande l'autocomplétion, qui attend « prefix » ; la recherche
 * complète attend « query ». Deux noms distincts côté plateforme, et envoyer
 * l'un pour l'autre vaut un 400.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const q = (p.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ resultats: [] });

  const suggestion = p.get("suggestion") === "1";
  const args = new URLSearchParams(suggestion ? { prefix: q } : { query: q });
  for (const clef of ["lat", "lon"]) {
    const v = p.get(clef);
    if (v) args.set(clef, v);
  }

  try {
    const chemin = suggestion ? "/places/autocomplete" : "/places/search";
    const r = await appelCarte(`${chemin}?${args}`);
    const corps = await r.json().catch(() => null);
    if (!r.ok) {
      return NextResponse.json(
        { message: `${chemin} : refus ${r.status}`, resultats: [] },
        { status: 502 },
      );
    }
    return NextResponse.json({ resultats: Array.isArray(corps) ? corps : [] });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json(
      { message: (e as Error).message, resultats: [] },
      { status: configuration ? 503 : 502 },
    );
  }
}
