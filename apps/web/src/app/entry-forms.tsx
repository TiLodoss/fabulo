import { type FormEvent, useState } from "react";
import { type LocalSession, useEnterRoom } from "@/lib/local-mode/queries";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

const SESSION_ENDED_MESSAGE =
  "You are no longer in the room. It may have been closed, or you were away for too long.";

type Props = {
  previous: LocalSession | null;
  hasEnded: boolean;
};

// Only rendered in the browser, once the session is known: the address can be read directly.
function readSharedRoomCode(): string {
  return new URLSearchParams(window.location.search).get("room")?.trim().toUpperCase() ?? "";
}

export function EntryForms({ previous, hasEnded }: Props) {
  const [hostUsername, setHostUsername] = useState(previous?.player.username ?? "Host");
  const [roomCode, setRoomCode] = useState(() => previous?.roomCode ?? readSharedRoomCode());
  const [username, setUsername] = useState(previous?.player.username ?? "");
  const enterRoom = useEnterRoom();
  const isJoining = enterRoom.isPending && Boolean(enterRoom.variables.roomCode);
  const isCreating = enterRoom.isPending && !isJoining;

  function handleCreate(event: FormEvent): void {
    event.preventDefault();
    enterRoom.mutate({ username: hostUsername });
  }

  function handleJoin(event: FormEvent): void {
    event.preventDefault();
    enterRoom.mutate({ roomCode, username });
  }

  return (
    <>
      <ErrorMessage
        message={
          enterRoom.error?.message ??
          (hasEnded && enterRoom.isIdle ? SESSION_ENDED_MESSAGE : undefined)
        }
      />

      <section style={styles.grid}>
        <form style={styles.card} onSubmit={handleJoin}>
          <h2 style={styles.cardTitle}>Join existing room</h2>
          <label style={styles.label}>
            Room code
            <input
              style={styles.input}
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
              minLength={6}
              maxLength={6}
              autoComplete="off"
              autoCapitalize="characters"
              required
            />
          </label>
          <label style={styles.label}>
            Username
            <input
              style={styles.input}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              minLength={2}
              maxLength={24}
              required
            />
          </label>
          <Button disabled={enterRoom.isPending} type="submit">
            {isJoining ? "Joining..." : "Join room"}
          </Button>
        </form>

        <form style={styles.card} onSubmit={handleCreate}>
          <h2 style={styles.cardTitle}>Host a new room</h2>
          <label style={styles.label}>
            Host username
            <input
              style={styles.input}
              value={hostUsername}
              onChange={(event) => setHostUsername(event.target.value)}
              minLength={2}
              maxLength={24}
              required
            />
          </label>
          <Button disabled={enterRoom.isPending} type="submit">
            {isCreating ? "Creating..." : "Create room"}
          </Button>
        </form>
      </section>
    </>
  );
}
