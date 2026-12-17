import { NextRequest, NextResponse } from "next/server";
import { CarteNonConfiguree, sessionDeTuiles } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

const MAPS = (process.env.MAPS_BASE_URL ?? "https://map.yowyob.com").replace(/\/+$/, "");

/**
 * Relais de tuiles pour les clients qui ne savent pas porter un jeton
 * eux-mêmes, Leaflet en particulier. Le jeton de session est ajouté ici.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ chemin: string[] }> }) {
  const { chemin } = await params;
  try {
    const { valeur } = await sessionDeTuiles();
    const r = await fetch(
      `${MAPS}/maas-api/v1/tiles/tilesets/${chemin.map(encodeURIComponent).join("/")}?token=${encodeURIComponent(valeur)}`,
      { cache: "no-store" },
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
