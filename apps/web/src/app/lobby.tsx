import { useState } from "react";
import type { LocalRoomState } from "@/lib/local-mode/lobby";
import {
  type LocalSession,
  errorMessage,
  useSetReady,
  useStartGame,
} from "@/lib/local-mode/queries";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

type Props = {
  session: LocalSession;
  /** Undefined until the first answer of the server. */
  room: LocalRoomState | undefined;
};

export function Lobby({ session, room }: Props) {
  return (
    <>
      <h1 style={styles.cardTitle}>
        Lobby <span style={styles.roomCode}>{session.roomCode}</span>
      </h1>
      <ShareLink roomCode={session.roomCode} />
      {room ? (
        <>
          <PlayerList players={room.players} myId={session.player.id} />
          {session.player.role === "HOST" ? (
            <HostControls room={room} />
          ) : (
            <PlayerControls session={session} room={room} />
          )}
        </>
      ) : (
        <p style={styles.caption}>Loading players...</p>
      )}
    </>
  );
}

function ShareLink({ roomCode }: { roomCode: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const link = `${window.location.origin}/?room=${roomCode}`;

  async function handleCopy(): Promise<void> {
    await navigator.clipboard.writeText(link);
    setIsCopied(true);
  }

  return (
    <div style={styles.share}>
      <p style={styles.caption}>Share this link:</p>
      <span style={styles.shareLink}>{link}</span>
      {/* Browsers only provide the clipboard over HTTPS or on localhost. */}
      {navigator.clipboard ? (
        <Button secondary onClick={() => handleCopy().catch(() => setIsCopied(false))}>
          {isCopied ? "Copied" : "Copy link"}
        </Button>
      ) : null}
    </div>
  );
}

function PlayerList({ players, myId }: { players: LocalRoomState["players"]; myId: string }) {
  return (
    <ul style={styles.playerList} aria-label="Players" data-testid="player-list">
      {players.map((player) => (
        <li key={player.id} style={styles.playerRow}>
          <span style={styles.playerName}>{player.username}</span>
          {player.id === myId ? <span style={styles.tag}>(you)</span> : null}
          <span style={styles.playerStatus}>
            {player.isOnline ? null : (
              <span style={{ ...styles.tag, ...styles.warningTag }}>Offline</span>
            )}
            {player.role === "HOST" ? (
              <span style={styles.tag}>Host</span>
            ) : (
              <span style={{ ...styles.tag, ...(player.isReady && styles.positiveTag) }}>
                {player.isReady ? "Ready" : "Not ready"}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const SETTINGS = [
  { name: "roundCount", label: "Rounds", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { name: "writingSeconds", label: "Writing time", options: [30, 60, 90, 120, 180, 300, 600] },
  { name: "votingSeconds", label: "Voting time", options: [15, 30, 45, 60, 90, 120, 180, 300] },
] as const;

const DEFAULT_SETTINGS = { roundCount: 3, writingSeconds: 120, votingSeconds: 60 };

function formatOption(name: (typeof SETTINGS)[number]["name"], value: number): string {
  if (name === "roundCount") {
    return String(value);
  }

  return value < 60 ? `${value} s` : `${value / 60} min`.replace(".5 min", " min 30 s");
}

function HostControls({ room }: { room: LocalRoomState }) {
  const startGame = useStartGame(room.roomCode);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  return (
    <>
      <ErrorMessage message={errorMessage(startGame.error)} />
      <fieldset style={styles.settings}>
        <legend style={styles.legend}>Game settings</legend>
        {SETTINGS.map(({ name, label, options }) => (
          <label key={name} style={styles.label}>
            {label}
            <select
              style={styles.input}
              value={settings[name]}
              onChange={(event) => setSettings({ ...settings, [name]: Number(event.target.value) })}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {formatOption(name, value)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      <p style={styles.caption} role="status">
        {room.canStart ? "Everyone is ready." : getWaitingReason(room)}
      </p>
      <Button
        disabled={!room.canStart || startGame.isPending}
        onClick={() => startGame.mutate(settings)}
      >
        Start game
      </Button>
    </>
  );
}

function getWaitingReason({ players, minPlayers }: LocalRoomState): string {
  const waitedFor = players.filter((player) => player.role !== "HOST" && !player.isReady);

  return waitedFor.length > 0
    ? `Waiting for ${waitedFor.map((player) => player.username).join(", ")} to be ready.`
    : `At least ${minPlayers} players are needed to start.`;
}

function PlayerControls({ session, room }: { session: LocalSession; room: LocalRoomState }) {
  const setReady = useSetReady(session);
  const isReady = room.players.some((player) => player.id === session.player.id && player.isReady);

  return (
    <>
      <ErrorMessage message={errorMessage(setReady.error)} />
      <p style={styles.caption} role="status">
        {isReady ? "Waiting for the host to start the game." : "Tell the host when you are ready."}
      </p>
      <Button
        secondary={isReady}
        disabled={setReady.isPending}
        onClick={() => setReady.mutate(!isReady)}
      >
        {isReady ? "I'm not ready" : "I'm ready"}
      </Button>
    </>
  );
}
