"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Navigation, LoaderCircle } from "lucide-react";

type Etat =
  | { phase: "attente" }
  | { phase: "trouvee"; lat: number; lon: number; precision: number }
  | { phase: "refusee"; motif: string };

const MOTIFS: Record<number, string> = {
  1: "Vous avez refusé la localisation.",
  2: "Votre position reste introuvable.",
  3: "La localisation a pris trop de temps.",
};

/**
 * Localisation de l'accueil.
 *
 * Elle part dès l'ouverture de la page, et non sur un clic : la carte doit se
 * poser là où l'on est sans qu'il faille le demander. Le navigateur garde la
 * main sur le consentement — un refus n'est pas une panne, et le lien vers la
 * carte reste ouvert dans tous les cas.
 */
export function AutourDeVous() {
  const [etat, setEtat] = useState<Etat>({ phase: "attente" });

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setEtat({ phase: "refusee", motif: "Votre navigateur ne sait pas vous localiser." });
      return;
    }
    let vivant = true;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!vivant) return;
        setEtat({
          phase: "trouvee",
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          precision: Math.round(p.coords.accuracy),
        });
      },
      (e) => {
        if (!vivant) return;
        setEtat({ phase: "refusee", motif: MOTIFS[e.code] ?? "Localisation indisponible." });
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
    return () => {
      vivant = false;
    };
  }, []);

  const lien =
    etat.phase === "trouvee"
      ? `/navigoo?lat=${etat.lat.toFixed(6)}&lon=${etat.lon.toFixed(6)}`
      : "/navigoo";

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900">
            {etat.phase === "attente" ? (
              <LoaderCircle size={18} className="animate-spin" />
            ) : (
              <MapPin size={18} />
            )}
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Autour de vous</h2>
            <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
              {etat.phase === "attente" && "Localisation en cours…"}
              {etat.phase === "trouvee" &&
                `Position trouvée à ${etat.precision} m près. La carte s'ouvrira ici.`}
              {etat.phase === "refusee" && `${etat.motif} La carte s'ouvrira sur Yaoundé.`}
            </p>
          </div>
        </div>

        <Link
          href={lien}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Navigation size={16} />
          Ouvrir la carte
        </Link>
      </div>
    </section>
  );
}
