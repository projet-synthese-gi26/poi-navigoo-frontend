import { redirect } from "next/navigation";

/**
 * L'identification passe par YowAuth, portail unique de Yowyob. Cette page ne
 * porte plus de formulaire : elle envoie au portail, qui seul voit le mot de
 * passe. L'ancien écran local est conservé à côté, désactivé, le temps que la
 * migration soit confirmée en production.
 */
export const dynamic = "force-dynamic";

export default function Page() {
  redirect("/api/auth/sso/start?prompt=create");
}
