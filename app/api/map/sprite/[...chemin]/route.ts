import { NextResponse } from "next/server";
import { appelMartin } from "@/lib/maps/yowyob";

/**
 * Relais de la planche de pictogrammes.
 *
 * MapLibre en demande l'index puis l'image, en deux résolutions. Le serveur de
 * tuiles l'assemble à la première requête, qui peut donc être lente ; d'où la
 * mise en cache longue, ces pictogrammes ne changeant jamais en cours de route.
 */
export async function GET(_r: Request, { params }: { params: Promise<{ chemin: string[] }> }) {
  try {
    const { chemin } = await params;
    const r = await appelMartin(`/sprite/${chemin.map(encodeURIComponent).join("/")}`);
    if (!r.ok) return new NextResponse(null, { status: r.status });
    const json = chemin.join("/").endsWith(".json");
    return new NextResponse(await r.arrayBuffer(), {
      headers: {
        "Content-Type": json ? "application/json" : "image/png",
        "Cache-Control": "public, max-age=604800, immutable",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
