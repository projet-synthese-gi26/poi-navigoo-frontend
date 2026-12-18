import { NextResponse } from "next/server";
import { appelMartin } from "@/lib/maps/yowyob";

/**
 * Relais des polices de carte.
 *
 * MapLibre ne sait rendre aucune étiquette sans elles : ni nom de rue, ni nom
 * de ville. Il les réclame par pile et par plage de caractères, en `.pbf` —
 * suffixe que le serveur de tuiles, lui, n'attend pas.
 */
export async function GET(_r: Request, { params }: { params: Promise<{ chemin: string[] }> }) {
  try {
    const { chemin } = await params;
    const [pile, plage] = [chemin[0] ?? "", (chemin[1] ?? "").replace(/\.pbf$/, "")];
    const r = await appelMartin(`/font/${encodeURIComponent(pile)}/${encodeURIComponent(plage)}`);
    if (!r.ok) return new NextResponse(null, { status: r.status });
    return new NextResponse(await r.arrayBuffer(), {
      headers: {
        "Content-Type": "application/x-protobuf",
        // Jamais Content-Encoding : le corps est déjà décompressé ici, et
        // l'annoncer comprimé rend la police illisible, donc la carte muette.
        "Cache-Control": "public, max-age=604800, immutable",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
