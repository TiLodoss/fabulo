import {
  type LocalSession,
  errorMessage,
  useExitRoom,
  useRoomState,
} from "@/lib/local-mode/queries";
import { Game } from "./game";
import { Lobby } from "./lobby";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

export function Room({ session }: { session: LocalSession }) {
  const { data: room, dataUpdatedAt } = useRoomState(session.roomCode);
  const exitRoom = useExitRoom(session);
  const isHost = session.player.role === "HOST";

  function handleExit(): void {
    // Leaving the lobby is harmless: the player can join again.
    const question = isHost
      ? "Fermer la salle pour tout le monde?"
      : room?.status === "IN_PROGRESS"
        ? "Quitter la partie? Tu ne pourras pas revenir."
        : null;

    if (!question || window.confirm(question)) {
      exitRoom.mutate();
    }
  }

  return (
    <div style={styles.room}>
      <ErrorMessage message={errorMessage(exitRoom.error)} />
      <section style={styles.card}>
        {room?.game ? (
          <Game session={session} game={room.game} receivedAt={dataUpdatedAt} />
        ) : (
          <Lobby session={session} room={room} />
        )}
        <Button secondary disabled={exitRoom.isPending} onClick={handleExit}>
          {isHost ? "Fermer la salle" : "Quitter"}
        </Button>
      </section>
    </div>
  );
}
