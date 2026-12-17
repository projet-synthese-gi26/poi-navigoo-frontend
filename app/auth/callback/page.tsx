"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authService } from "@/services/authService";
import type { AppUser } from "@/types";

/**
 * Retour de YowAuth, à l'adresse déclarée au noyau. Le code est échangé par le
 * serveur du front, qui seul détient la clé de l'application et le vérificateur
 * PKCE : la page n'en voit jamais rien.
 */
export default function RetourSso() {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  // Un code d'autorisation ne sert qu'une fois : l'échange ne doit partir
  // qu'une seule fois, même si l'effet est rejoué au double montage.
  const dejaParti = useRef(false);

  useEffect(() => {
    if (dejaParti.current) return;
    dejaParti.current = true;
    let annule = false;
    const params = new URLSearchParams(window.location.search);
    // Le code ne doit rester ni dans l'historique ni dans un signet.
    window.history.replaceState(null, "", "/auth/callback");

    void (async () => {
      try {
        if (params.get("error")) throw new Error("La connexion a été annulée.");
        const reponse = await fetch("/api/auth/sso/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: params.get("code"), state: params.get("state") }),
          cache: "no-store",
        });
        const charge = (await reponse.json().catch(() => ({}))) as {
          profile?: Record<string, unknown>;
          session?: Record<string, unknown>;
        };
        if (!reponse.ok || !charge.profile || !charge.session) {
          throw new Error("La connexion n'a pas pu être finalisée. Recommencez.");
        }
        if (annule) return;

        const p = charge.profile;
        const s = charge.session;
        const utilisateur: AppUser = {
          id: String(p.id ?? ""),
          userId: String(s.userId ?? p.id ?? ""),
          organizationId: String(s.organizationId ?? ""),
          username: String(p.username ?? ""),
          email: String(p.email ?? ""),
          role: "USER",
          isActive: true,
          accessToken: String(s.accessToken ?? ""),
          createdAt: new Date().toISOString(),
        } as AppUser;
        authService.saveSession(utilisateur);
        router.replace("/navigoo");
      } catch (e) {
        if (!annule) setErreur(e instanceof Error ? e.message : "Connexion impossible.");
      }
    })();

    return () => {
      annule = true;
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      {erreur ? (
        <div className="max-w-sm text-center">
          <p className="mb-4 text-sm text-red-600">{erreur}</p>
          <Link href="/signin" className="text-sm underline">
            Retour à la connexion
          </Link>
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Connexion en cours…</p>
      )}
    </main>
  );
}
