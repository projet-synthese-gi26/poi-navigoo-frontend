import { NextRequest, NextResponse } from "next/server";
import { appelCarte, CarteNonConfiguree } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/** Géocodage inverse : remplace l'appel direct à MapTiler, clé comprise. */
export async function GET(req: NextRequest) {
  const lat = req.nextUrl.searchParams.get("lat");
  const lon = req.nextUrl.searchParams.get("lon");
  if (!lat || !lon) {
    return NextResponse.json({ message: "lat et lon sont requis" }, { status: 400 });
  }
  try {
    const r = await appelCarte(`/geocode/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    const corps = await r.json().catch(() => null);
    return NextResponse.json(corps ?? { message: "Réponse illisible de la plateforme" }, {
      status: r.ok ? 200 : 502,
    });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json(
      { message: (e as Error).message },
      { status: configuration ? 503 : 502 },
    );
  }
}
