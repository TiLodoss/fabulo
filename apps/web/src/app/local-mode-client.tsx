"use client";

import { useLocalSession } from "@/lib/local-mode/queries";
import { EntryForms } from "./entry-forms";
import { Room } from "./room";
import { styles } from "./styles";

export function LocalModeClient() {
  const { isPending, session, previous, hasEnded } = useLocalSession();

  return (
    <main style={styles.page}>
      {session ? (
        <Room key={session.player.id} session={session} />
      ) : (
        <>
          <header style={styles.heroCard}>
            <p style={styles.eyebrow}>Fabulo</p>
            <h1 style={styles.title}>Mode local</h1>
            <p style={styles.subtitle}>
              {isPending
                ? "Connexion…"
                : "Crée une salle ou rejoins-en une avec un simple nom de joueur. Aucun compte requis."}
            </p>
          </header>
          {isPending ? null : <EntryForms previous={previous} hasEnded={hasEnded} />}
        </>
      )}
    </main>
  );
}
