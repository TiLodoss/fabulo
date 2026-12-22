import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import type { GameSettings, LocalRoomState } from "@/lib/local-mode/lobby";
import {
  type LocalSession,
  errorMessage,
  useSetReady,
  useStartGame,
} from "@/lib/local-mode/queries";
import { drawStoryHooks, SHOWN_HOOKS, STORY_HOOKS } from "@/lib/story/hooks";
import { isStoryTheme, STORY_THEMES, type StoryTheme } from "@/lib/story/themes";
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
        Salle d’attente <span style={styles.roomCode}>{session.roomCode}</span>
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
        <p style={styles.caption}>Chargement des joueurs…</p>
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
      {/* Black on white with its quiet zone in every theme: some cameras read nothing else. */}
      <QRCodeSVG
        value={link}
        size={168}
        marginSize={4}
        role="img"
        title="Code QR pour rejoindre la salle"
        style={styles.qrCode}
      />
      <div style={styles.shareDetails}>
        <p style={styles.caption}>Scanne le code ou partage ce lien&nbsp;:</p>
        <span style={styles.shareLink}>{link}</span>
        {/* Browsers only provide the clipboard over HTTPS or on localhost. */}
        {navigator.clipboard ? (
          <Button secondary onClick={() => handleCopy().catch(() => setIsCopied(false))}>
            {isCopied ? "Copié" : "Copier le lien"}
          </Button>
        ) : null}
        {isLoopback(window.location.hostname) ? (
          <p style={styles.caption}>
            Cette adresse ne fonctionne que sur cet ordinateur. Pour inviter des téléphones, ouvre
            Fabulo avec l’adresse réseau de l’ordinateur, par exemple http://192.168.1.20:3000.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** An address that leads to the device itself: other devices cannot join through it. */
export function isLoopback(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function PlayerList({ players, myId }: { players: LocalRoomState["players"]; myId: string }) {
  return (
    <ul style={styles.playerList} aria-label="Joueurs" data-testid="player-list">
      {players.map((player) => (
        <li key={player.id} style={styles.playerRow}>
          <span style={styles.playerName}>{player.username}</span>
          {player.id === myId ? <span style={styles.tag}>(toi)</span> : null}
          <span style={styles.playerStatus}>
            {player.isOnline ? null : (
              <span style={{ ...styles.tag, ...styles.warningTag }}>Hors ligne</span>
            )}
            {player.role === "HOST" ? (
              <span style={styles.tag}>Hôte</span>
            ) : (
              <span style={{ ...styles.tag, ...(player.isReady && styles.positiveTag) }}>
                {player.isReady ? "Prêt" : "Pas prêt"}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const SETTINGS = [
  { name: "roundCount", label: "Manches", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { name: "writingSeconds", label: "Temps d’écriture", options: [30, 60, 90, 120, 180, 300, 600] },
  { name: "votingSeconds", label: "Temps de vote", options: [15, 30, 45, 60, 90, 120, 180, 300] },
] as const;

const DEFAULT_SETTINGS: Required<GameSettings> = {
  roundCount: 3,
  writingSeconds: 120,
  votingSeconds: 60,
  storyTheme: null,
  storyHook: null,
};

function formatOption(name: (typeof SETTINGS)[number]["name"], value: number): string {
  if (name === "roundCount") {
    return String(value);
  }

  return value < 60 ? `${value} s` : `${value / 60} min`.replace(".5 min", " min 30 s");
}

function HostControls({ room }: { room: LocalRoomState }) {
  const startGame = useStartGame(room.roomCode);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // The hooks offered for the theme: drawn when it is chosen, and again on request.
  const [hooks, setHooks] = useState<string[]>([]);

  function chooseTheme(storyTheme: StoryTheme | null): void {
    setSettings({ ...settings, storyTheme, storyHook: null });
    setHooks(storyTheme ? drawStoryHooks(storyTheme) : []);
  }

  return (
    <>
      <ErrorMessage message={errorMessage(startGame.error)} />
      <fieldset style={styles.settings}>
        <legend style={styles.legend}>Réglages de la partie</legend>
        <div style={styles.settingsRow}>
          {SETTINGS.map(({ name, label, options }) => (
            <label key={name} style={styles.label}>
              {label}
              <select
                style={styles.input}
                value={settings[name]}
                onChange={(event) =>
                  setSettings({ ...settings, [name]: Number(event.target.value) })
                }
              >
                {options.map((value) => (
                  <option key={value} value={value}>
                    {formatOption(name, value)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label style={styles.label}>
          Thème de l’histoire
          <select
            style={styles.input}
            value={settings.storyTheme ?? ""}
            onChange={({ target }) => chooseTheme(isStoryTheme(target.value) ? target.value : null)}
          >
            <option value="">Libre</option>
            {Object.entries(STORY_THEMES).map(([theme, label]) => (
              <option key={theme} value={theme}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {settings.storyTheme ? (
          <HookPicker
            theme={settings.storyTheme}
            hooks={hooks}
            value={settings.storyHook}
            onChange={(storyHook) => setSettings({ ...settings, storyHook })}
            onDraw={() =>
              setHooks(
                drawStoryHooks(settings.storyTheme!, { shown: hooks, kept: settings.storyHook }),
              )
            }
          />
        ) : null}
      </fieldset>
      <p style={styles.caption} role="status">
        {room.canStart ? "Tout le monde est prêt." : getWaitingReason(room)}
      </p>
      <Button
        disabled={!room.canStart || startGame.isPending}
        onClick={() => startGame.mutate(settings)}
      >
        Commencer la partie
      </Button>
    </>
  );
}

type HookPickerProps = {
  theme: StoryTheme;
  hooks: string[];
  value: string | null;
  onChange: (hook: string | null) => void;
  onDraw: () => void;
};

function HookPicker({ theme, hooks, value, onChange, onDraw }: HookPickerProps) {
  return (
    <fieldset style={styles.hooks}>
      <legend style={styles.hookLegend}>Accroche</legend>
      {[null, ...hooks].map((hook) => (
        <label
          key={hook ?? ""}
          style={{ ...styles.hookOption, ...(hook === value && styles.chosenHook) }}
        >
          <input
            type="radio"
            name="storyHook"
            checked={hook === value}
            onChange={() => onChange(hook)}
            style={styles.hookRadio}
          />
          {hook ? STORY_HOOKS[theme][hook] : "Aucune"}
        </label>
      ))}
      {Object.keys(STORY_HOOKS[theme]).length > SHOWN_HOOKS ? (
        <Button secondary onClick={onDraw}>
          D’autres idées
        </Button>
      ) : null}
    </fieldset>
  );
}

function getWaitingReason({ players, minPlayers }: LocalRoomState): string {
  const waitedFor = players.filter((player) => player.role !== "HOST" && !player.isReady);

  return waitedFor.length > 0
    ? `En attente de\u00a0: ${waitedFor.map((player) => player.username).join(", ")}.`
    : `Il faut au moins ${minPlayers} joueurs pour commencer.`;
}

function PlayerControls({ session, room }: { session: LocalSession; room: LocalRoomState }) {
  const setReady = useSetReady(session);
  const isReady = room.players.some((player) => player.id === session.player.id && player.isReady);

  return (
    <>
      <ErrorMessage message={errorMessage(setReady.error)} />
      <p style={styles.caption} role="status">
        {isReady
          ? "En attente du lancement de la partie par l’hôte."
          : "Dis à l’hôte quand tu es prêt."}
      </p>
      <Button
        secondary={isReady}
        disabled={setReady.isPending}
        onClick={() => setReady.mutate(!isReady)}
      >
        {isReady ? "Je ne suis plus prêt" : "Je suis prêt"}
      </Button>
      <HookCatalog />
    </>
  );
}

/**
 * Every hook of every theme, folded: the players can suggest one to the host aloud, without looking at the
 * host's screen. Which one the host chooses is only known when the game starts.
 */
function HookCatalog() {
  return (
    <details style={styles.hookCatalog}>
      <summary style={styles.hookSummary}>Voir les accroches possibles</summary>
      <div style={styles.hookCatalogBody}>
        <p style={styles.caption}>
          L’hôte choisit le thème et l’accroche&nbsp;: dis-lui laquelle te tente.
        </p>
        {/* Only the names of the themes: each one unfolds on its own. */}
        {(Object.keys(STORY_THEMES) as StoryTheme[]).map((theme) => (
          <details key={theme}>
            <summary style={styles.hookThemeSummary}>{STORY_THEMES[theme]}</summary>
            <ul style={styles.hookCatalogList}>
              {Object.values(STORY_HOOKS[theme]).map((hook) => (
                <li key={hook}>{hook}</li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </details>
  );
}
