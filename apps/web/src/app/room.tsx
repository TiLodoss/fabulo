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
      ? "Close the room for everyone?"
      : room?.status === "IN_PROGRESS"
        ? "Leave the game? You will not be able to come back."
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
          {isHost ? "Close room" : "Leave"}
        </Button>
      </section>
    </div>
  );
}
