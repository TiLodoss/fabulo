"use client";

import { useLocalSession } from "@/lib/local-mode/queries";
import { Decor } from "./christmas-decor";
import { EntryForms } from "./entry-forms";
import { Room } from "./room";
import { styles } from "./styles";
import { THEME } from "./theme";

export function LocalModeClient() {
  const { isPending, session, previous, hasEnded } = useLocalSession();

  return (
    <main className={session ? "scene scene-room" : "scene"} style={styles.page}>
      <Decor theme={THEME} />
      {session ? (
        <Room key={session.player.id} session={session} />
      ) : (
        <>
          <header style={styles.heroCard}>
            <p style={styles.brand}>Fabulo</p>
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
