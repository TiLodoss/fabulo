import {
  type LocalSession,
  errorMessage,
  useExitRoom,
  useRoomState,
} from "@/lib/local-mode/queries";
import { Lobby } from "./lobby";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

export function Room({ session }: { session: LocalSession }) {
  const { data: room } = useRoomState(session.roomCode);
  const exitRoom = useExitRoom(session);
  const isHost = session.player.role === "HOST";
  const hasStarted = room?.status === "IN_PROGRESS";

  function handleExit(): void {
    // Leaving the lobby is harmless: the player can join again.
    const question = isHost
      ? "Close the room for everyone?"
      : hasStarted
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
        {hasStarted ? <GameStarted session={session} /> : <Lobby session={session} room={room} />}
        <Button secondary disabled={exitRoom.isPending} onClick={handleExit}>
          {isHost ? "Close room" : "Leave"}
        </Button>
      </section>
    </div>
  );
}

// Placeholder: the writing rounds (sprint 04) replace it.
function GameStarted({ session }: { session: LocalSession }) {
  return (
    <>
      <h1 style={styles.title}>Game started</h1>
      <p style={styles.caption}>
        You are playing as {session.player.username} in room {session.roomCode}.
      </p>
    </>
  );
}
