"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Player = {
  id: string;
  username: string;
};

type SessionPlayer = Player & {
  role: "HOST" | "PLAYER";
};

type SessionState = {
  roomCode: string;
  sessionExpiresAt: string;
  player: SessionPlayer;
};

const SESSION_ENDED_MESSAGE = "Your session has ended. Create a new room or join again.";

async function parseError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? "Request failed.";
  } catch {
    return "Request failed.";
  }
}

export function LocalModeClient() {
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);

  const [hostUsername, setHostUsername] = useState("Host");
  const [joinRoomCode, setJoinRoomCode] = useState("");
  const [joinUsername, setJoinUsername] = useState("");

  const sessionTitle = useMemo(() => {
    if (!session) {
      return "No active local session";
    }

    return `${session.player.username} in ${session.roomCode}`;
  }, [session]);

  async function loadPlayers(roomCode: string): Promise<void> {
    const response = await fetch(`/api/local/rooms/${encodeURIComponent(roomCode)}/players`, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(await parseError(response));
    }

    const payload = (await response.json()) as { players: Player[] };
    setPlayers(payload.players);
  }

  async function loadSession(): Promise<void> {
    setIsLoadingSession(true);

    const response = await fetch("/api/local/session", { cache: "no-store" });

    if (!response.ok) {
      const { code } = (await response.json()) as { code?: string };
      if (code === "LOCAL_SESSION_INVALID") {
        setError(SESSION_ENDED_MESSAGE);
      }
      setSession(null);
      setPlayers([]);
      setIsLoadingSession(false);
      return;
    }

    const payload = (await response.json()) as SessionState;
    setSession(payload);

    try {
      await loadPlayers(payload.roomCode);
    } catch {
      setPlayers([]);
    }

    setIsLoadingSession(false);
  }

  async function createRoom(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const response = await fetch("/api/local/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: hostUsername }),
    });

    if (!response.ok) {
      setError(await parseError(response));
      setIsSubmitting(false);
      return;
    }

    const payload = (await response.json()) as SessionState;
    setSession(payload);
    setJoinRoomCode(payload.roomCode);

    try {
      await loadPlayers(payload.roomCode);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load players.");
    }

    setIsSubmitting(false);
  }

  async function joinRoom(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const normalizedCode = joinRoomCode.trim().toUpperCase();

    const response = await fetch(
      `/api/local/rooms/${encodeURIComponent(normalizedCode)}/claim-username`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: joinUsername }),
      },
    );

    if (!response.ok) {
      setError(await parseError(response));
      setIsSubmitting(false);
      return;
    }

    const payload = (await response.json()) as SessionState;
    setSession(payload);
    setJoinRoomCode(payload.roomCode);

    try {
      await loadPlayers(payload.roomCode);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load players.");
    }

    setIsSubmitting(false);
  }

  useEffect(() => {
    const sharedRoomCode = new URLSearchParams(window.location.search).get("room");
    if (sharedRoomCode) {
      setJoinRoomCode(sharedRoomCode.trim().toUpperCase());
    }

    loadSession().catch(() => {
      setSession(null);
      setPlayers([]);
      setIsLoadingSession(false);
    });
  }, []);

  useEffect(() => {
    if (!session) {
      return;
    }

    let isCurrent = true;

    async function refreshLobby(roomCode: string): Promise<void> {
      const response = await fetch("/api/local/session", { cache: "no-store" });

      if (!isCurrent) {
        return;
      }

      if (response.status === 401) {
        setError(SESSION_ENDED_MESSAGE);
        setSession(null);
        setPlayers([]);
        return;
      }

      await loadPlayers(roomCode);
    }

    const interval = setInterval(() => {
      // Network or server hiccup: keep the last known lobby and retry on the next tick.
      refreshLobby(session.roomCode).catch(() => undefined);
    }, 2500);

    return () => {
      isCurrent = false;
      clearInterval(interval);
    };
  }, [session]);

  return (
    <main style={styles.page}>
      <section style={styles.heroCard}>
        <p style={styles.eyebrow}>Fabulo • Sprint 02</p>
        <h1 style={styles.title}>Local Mode Lobby</h1>
        <p style={styles.subtitle}>
          Create a room or join with just a username. No account required.
        </p>
        <p style={styles.session}>{isLoadingSession ? "Checking session..." : sessionTitle}</p>
      </section>

      {error ? (
        <p style={styles.error} data-testid="error-message">
          {error}
        </p>
      ) : null}

      <section style={styles.grid}>
        <form style={styles.card} onSubmit={createRoom}>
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
          <button style={styles.button} disabled={isSubmitting} type="submit">
            {isSubmitting ? "Creating..." : "Create room"}
          </button>
        </form>

        <form style={styles.card} onSubmit={joinRoom}>
          <h2 style={styles.cardTitle}>Join existing room</h2>
          <label style={styles.label}>
            Room code
            <input
              style={styles.input}
              value={joinRoomCode}
              onChange={(event) => setJoinRoomCode(event.target.value.toUpperCase())}
              minLength={6}
              maxLength={6}
              required
            />
          </label>
          <label style={styles.label}>
            Username
            <input
              style={styles.input}
              value={joinUsername}
              onChange={(event) => setJoinUsername(event.target.value)}
              minLength={2}
              maxLength={24}
              required
            />
          </label>
          <button style={styles.button} disabled={isSubmitting} type="submit">
            {isSubmitting ? "Joining..." : "Join room"}
          </button>
        </form>
      </section>

      {session ? (
        <section style={styles.lobbyCard}>
          <div style={styles.lobbyHeader}>
            <h2 style={styles.cardTitle}>Lobby {session.roomCode}</h2>
            <p style={styles.caption}>
              Session expires at {new Date(session.sessionExpiresAt).toLocaleTimeString()}
            </p>
          </div>
          <p style={styles.caption}>
            Share this link: {`${window.location.origin}/?room=${session.roomCode}`}
          </p>
          <ul style={styles.playerList} data-testid="player-list">
            {players.map((player) => (
              <li key={player.id} style={styles.playerRow}>
                <span>{player.username}</span>
                {player.id === session.player.id ? <strong style={styles.meTag}>you</strong> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    padding: "2rem 1.25rem 4rem",
    color: "#10211b",
    background:
      "radial-gradient(circle at 10% 20%, rgba(233,255,196,0.65), transparent 45%), radial-gradient(circle at 80% 10%, rgba(255,205,168,0.6), transparent 40%), linear-gradient(165deg, #f7fbef 0%, #e4f2ff 100%)",
    fontFamily: "Manrope, Avenir Next, Segoe UI, sans-serif",
  },
  heroCard: {
    maxWidth: "58rem",
    margin: "0 auto 1.25rem",
    border: "1px solid rgba(16, 33, 27, 0.15)",
    borderRadius: "1rem",
    padding: "1.25rem",
    backdropFilter: "blur(4px)",
    background: "rgba(255, 255, 255, 0.75)",
  },
  eyebrow: {
    margin: 0,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    fontSize: "0.75rem",
    color: "#376053",
  },
  title: {
    margin: "0.35rem 0 0",
    fontSize: "clamp(1.9rem, 4vw, 2.7rem)",
    fontFamily: "Space Grotesk, Manrope, sans-serif",
  },
  subtitle: {
    margin: "0.65rem 0 0",
    color: "#2f4a3f",
  },
  session: {
    margin: "0.8rem 0 0",
    color: "#103220",
    fontWeight: 700,
  },
  error: {
    maxWidth: "58rem",
    margin: "0 auto 1.25rem",
    padding: "0.75rem 1rem",
    borderRadius: "0.75rem",
    background: "#ffd9d1",
    border: "1px solid #f06b4f",
    color: "#7a1f0e",
  },
  grid: {
    maxWidth: "58rem",
    margin: "0 auto",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "1rem",
  },
  card: {
    border: "1px solid rgba(18, 28, 23, 0.16)",
    borderRadius: "1rem",
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.75rem",
    background: "rgba(255, 255, 255, 0.88)",
  },
  cardTitle: {
    margin: 0,
    fontFamily: "Space Grotesk, Manrope, sans-serif",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    fontSize: "0.95rem",
  },
  input: {
    borderRadius: "0.7rem",
    border: "1px solid #aec6bc",
    padding: "0.65rem 0.75rem",
    fontSize: "1rem",
    background: "#f9fdf8",
  },
  button: {
    marginTop: "0.25rem",
    border: "none",
    borderRadius: "0.8rem",
    padding: "0.7rem 1rem",
    fontWeight: 700,
    color: "white",
    background: "linear-gradient(120deg, #19744f 0%, #0f9f9f 100%)",
    cursor: "pointer",
  },
  lobbyCard: {
    maxWidth: "58rem",
    margin: "1rem auto 0",
    border: "1px solid rgba(18, 28, 23, 0.16)",
    borderRadius: "1rem",
    padding: "1rem",
    background: "rgba(255, 255, 255, 0.88)",
  },
  lobbyHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "0.75rem",
    flexWrap: "wrap",
  },
  caption: {
    margin: 0,
    color: "#446457",
    fontSize: "0.9rem",
  },
  playerList: {
    margin: "0.85rem 0 0",
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "0.5rem",
  },
  playerRow: {
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
    padding: "0.6rem 0.75rem",
    display: "flex",
    justifyContent: "space-between",
    background: "#fbfffd",
  },
  meTag: {
    textTransform: "uppercase",
    color: "#1a6f4d",
    letterSpacing: "0.05em",
    fontSize: "0.8rem",
  },
};
