import { NextRequest, NextResponse } from "next/server";
import { CarteNonConfiguree, appelCarte } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/**
 * Relais de tuiles pour les clients qui ne savent pas porter la clé eux-mêmes,
 * Leaflet en particulier.
 *
 * Le jeton de session existe pour le navigateur. Ici l'appel est serveur à
 * serveur : la clé suffit, et le jeton serait même nuisible puisqu'il oblige à
 * présenter un en-tête `Origin` que le client HTTP de Node ne transmet pas.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ chemin: string[] }> }) {
  const { chemin } = await params;
  try {
    const r = await appelCarte(`/tiles/tilesets/${chemin.map(encodeURIComponent).join("/")}`);
    if (!r.ok) return new NextResponse(null, { status: r.status });

    return new NextResponse(await r.arrayBuffer(), {
      status: 200,
      headers: {
        "Content-Type": r.headers.get("content-type") ?? "application/x-protobuf",
        // Surtout pas Content-Encoding : le client HTTP de Node a deja
        // decompresse le corps, l annoncer compresse le rend illisible.
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json({ message: (e as Error).message }, { status: configuration ? 503 : 502 });
  }
}
