import { NextRequest, NextResponse } from "next/server";
import { CarteNonConfiguree, appelCarte, sessionDeTuiles } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/**
 * Relais de tuiles pour les clients qui ne savent pas porter un jeton
 * eux-mêmes, Leaflet en particulier.
 *
 * La passerelle exige la clé de l'application sur toute route, jeton de session
 * ou non : l'appel passe donc par `appelCarte`, qui la pose, et le jeton reste
 * en paramètre pour la plateforme elle-même.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ chemin: string[] }> }) {
  const { chemin } = await params;
  try {
    const { valeur } = await sessionDeTuiles();
    // Le jeton est lié à un hôte : la plateforme le compare à l'en-tête Origin,
    // que le serveur doit donc annoncer lui-même.
    const r = await appelCarte(
      `/tiles/tilesets/${chemin.map(encodeURIComponent).join("/")}?token=${encodeURIComponent(valeur)}`,
      { headers: { Origin: `https://${process.env.MAPS_ORIGIN_HOST ?? "yowpoint.yowyob.com"}` } },
    );
    if (!r.ok) return new NextResponse(null, { status: r.status });
    return new NextResponse(await r.arrayBuffer(), {
      status: 200,
      headers: {
        "Content-Type": r.headers.get("content-type") ?? "application/octet-stream",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json({ message: (e as Error).message }, { status: configuration ? 503 : 502 });
  }
}
