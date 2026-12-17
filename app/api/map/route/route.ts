import { NextRequest, NextResponse } from "next/server";
import { appelCarte, CarteNonConfiguree } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/** Durée ISO 8601 (PT1H2M3S) en secondes. */
function secondes(duree: unknown): number {
  if (typeof duree === "number") return duree;
  if (typeof duree !== "string") return 0;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(duree);
  if (!m) return Number(duree) || 0;
  const [, j, h, min, s] = m;
  return (+(j ?? 0) * 86400) + (+(h ?? 0) * 3600) + (+(min ?? 0) * 60) + (+(s ?? 0));
}

const MODES: Record<string, string> = { driving: "DRIVING", bike: "CYCLING", cycling: "CYCLING", foot: "WALKING", walking: "WALKING" };

/**
 * Itinéraire de la plateforme Yowyob, rendu dans la forme que le front
 * attendait d'OSRM : un seul format à consommer côté client.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const [slon, slat, elon, elat] = ["slon", "slat", "elon", "elat"].map((k) => p.get(k));
  if (!slon || !slat || !elon || !elat) {
    return NextResponse.json({ code: "InvalidInput", message: "slon, slat, elon et elat sont requis" }, { status: 400 });
  }
  const mode = MODES[(p.get("profile") ?? "driving").toLowerCase()] ?? "DRIVING";

  try {
    const r = await appelCarte("/routing/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        waypoints: [
          { latitude: Number(slat), longitude: Number(slon) },
          { latitude: Number(elat), longitude: Number(elon) },
        ],
        mode,
      }),
    });
    if (!r.ok) {
      return NextResponse.json(
        { code: "Error", message: `Itinéraire refusé par la plateforme (${r.status})` },
        { status: 502 },
      );
    }
    const corps = await r.json();
    const proposition = corps?.data ?? corps;
    const premiere = (proposition?.routes ?? [])[0];
    if (!premiere) {
      return NextResponse.json({ code: "NoRoute", routes: [] }, { status: 200 });
    }

    const points: [number, number][] = (premiere.corridorPoints ?? [])
      .map((pt: any) => [pt.longitude ?? pt.lon ?? pt.lng, pt.latitude ?? pt.lat])
      .filter(([x, y]: any[]) => typeof x === "number" && typeof y === "number");

    const etapes = (premiere.instructions ?? []).map((i: any) => ({
      distance: i.distanceMeters ?? 0,
      duration: 0,
      name: "",
      instruction: i.text ?? "",
      maneuver: { type: (i.maneuverType ?? "").toLowerCase().replace(/_/g, " ") },
    }));

    return NextResponse.json({
      code: "Ok",
      routes: [
        {
          distance: premiere.distanceMeters ?? 0,
          duration: secondes(premiere.duration),
          geometry: { type: "LineString", coordinates: points },
          legs: [{ steps: etapes }],
        },
      ],
    });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json(
      { code: "Error", message: (e as Error).message },
      { status: configuration ? 503 : 502 },
    );
  }
}
