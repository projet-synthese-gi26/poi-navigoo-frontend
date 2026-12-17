import { NextRequest, NextResponse } from "next/server";
import { CarteNonConfiguree, styleDeCarte } from "@/lib/maps/yowyob";

export const dynamic = "force-dynamic";

/** Style MapLibre servi au navigateur, tuiles déjà signées par le jeton de session. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ theme: string }> }) {
  const { theme } = await params;
  try {
    const style = await styleDeCarte(theme);
    return NextResponse.json(style, {
      headers: { "Cache-Control": "private, max-age=60" },
    });
  } catch (e) {
    const configuration = e instanceof CarteNonConfiguree;
    return NextResponse.json(
      { message: (e as Error).message },
      { status: configuration ? 503 : 502 },
    );
  }
}
