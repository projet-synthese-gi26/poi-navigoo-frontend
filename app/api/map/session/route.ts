import { NextResponse } from "next/server";
import { CarteNonConfiguree, sessionDeTuiles } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/** Jeton de session de tuiles, pour un code qui construit ses URL lui-même. */
export async function GET() {
  try {
    const { valeur, expireA } = await sessionDeTuiles();
    return NextResponse.json({ token: valeur, expiresAt: new Date(expireA).toISOString() });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json(
      { message: (e as Error).message },
      { status: configuration ? 503 : 502 },
    );
  }
}
