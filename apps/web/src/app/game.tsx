import {
  type LocalSession,
  errorMessage,
  useControlRound,
  useVote,
} from "@/lib/local-mode/queries";
import type { GameState, RoundState } from "@/lib/local-mode/rounds";
import { formatCountdown, useCountdown } from "@/lib/use-countdown";
import { FinishedStory } from "./story";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";
import { WritingPhase } from "./writing";

const PHASE_LABELS = { WRITING: "Écriture", VOTING: "Vote", RESULTS: "Résultats" };

type Props = {
  session: LocalSession;
  game: GameState;
  /** When the state was received, by the local clock. */
  receivedAt: number;
};

export function Game({ session, game, receivedAt }: Props) {
  return game.round ? (
    <RoundScreen session={session} game={game} round={game.round} receivedAt={receivedAt} />
  ) : (
    <FinishedStory
      roomCode={session.roomCode}
      game={game}
      isHost={session.player.role === "HOST"}
    />
  );
}

function RoundScreen({ session, game, round, receivedAt }: Props & { round: RoundState }) {
  const remainingMs = useCountdown(round.remainingMs, receivedAt, round.isPaused);
  const isLastRound = round.number === game.roundCount;
  const { roomCode } = session;

  return (
    <>
      <div style={styles.roundHeader}>
        {/* Announced on each change of round or phase; the countdown is not. */}
        <div role="status">
          <h1 style={styles.roundTitle}>
            Manche {round.number} sur {game.roundCount}&nbsp;: {PHASE_LABELS[round.phase]}
            {round.isPaused ? " (en pause)" : ""}
          </h1>
        </div>
        <span
          style={{ ...styles.countdown, ...(remainingMs <= 10_000 && styles.warningTag) }}
          data-testid="countdown"
        >
          {formatCountdown(remainingMs)}
        </span>
      </div>
      {round.isPaused ? <p style={styles.banner}>L’hôte a mis la partie en pause.</p> : null}

      {/* Keyed on the round: nothing typed or chosen in a round can show up in the next one. */}
      {round.phase === "WRITING" ? (
        <WritingPhase
          key={round.number}
          roomCode={roomCode}
          story={game.story}
          storyTheme={game.storyTheme}
          storyHook={game.storyHook}
          round={round}
          remainingMs={remainingMs}
        />
      ) : round.phase === "VOTING" ? (
        <VotingPhase key={round.number} roomCode={roomCode} round={round} />
      ) : (
        <ResultsPhase round={round} isLastRound={isLastRound} />
      )}

      {session.player.role === "HOST" ? (
        <RoundControls roomCode={roomCode} round={round} isLastRound={isLastRound} />
      ) : null}
    </>
  );
}

function VotingPhase({ roomCode, round }: { roomCode: string; round: RoundState }) {
  const vote = useVote(roomCode);

  return (
    <>
      <ErrorMessage message={errorMessage(vote.error)} />
      <p style={styles.caption}>
        {round.canVote
          ? "Vote pour le texte que tu préfères. Les auteurs sont révélés après le vote."
          : `Votes reçus\u00a0: ${round.votedCount} sur ${round.expectedVotes}.`}
      </p>
      <ul style={styles.texts} aria-label="Textes">
        {round.submissions.map((submission) => (
          <li
            key={submission.id}
            style={{
              ...styles.textCard,
              ...(submission.id === round.myVote && styles.chosenCard),
            }}
          >
            <p style={styles.storyText}>{submission.text}</p>
            {submission.isMine ? <span style={styles.tag}>Ton texte</span> : null}
            {submission.id === round.myVote ? (
              <span style={{ ...styles.tag, ...styles.positiveTag }}>Ton vote</span>
            ) : null}
            {/* Shown but disabled during a pause, so that the choice stays where it was. */}
            {(round.canVote || (round.isPaused && !round.myVote)) && !submission.isMine ? (
              <Button
                disabled={vote.isPending || round.isPaused}
                onClick={() =>
                  vote.mutate({ roundNumber: round.number, submissionId: submission.id })
                }
              >
                Voter
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function ResultsPhase({ round, isLastRound }: { round: RoundState; isLastRound: boolean }) {
  const hasVote = round.submissions.length > 1;

  return (
    <>
      {round.submissions.length === 0 ? <p>Personne n’a rien écrit pendant cette manche.</p> : null}
      <ol style={styles.texts} aria-label="Résultats">
        {round.submissions.map((submission) => (
          <li
            key={submission.id}
            style={{ ...styles.textCard, ...(submission.isWinner && styles.winnerCard) }}
          >
            <p style={styles.storyText}>{submission.text}</p>
            <p style={styles.caption}>
              {submission.author}
              {submission.isMine ? " (toi)" : ""}
              {hasVote
                ? ` · ${submission.voteCount} vote${(submission.voteCount ?? 0) > 1 ? "s" : ""}`
                : ""}
            </p>
            {submission.isWinner ? (
              <span style={{ ...styles.tag, ...styles.positiveTag }}>Texte gagnant</span>
            ) : null}
          </li>
        ))}
      </ol>
      <p style={styles.caption}>
        {isLastRound
          ? "L’histoire sera révélée à la fin du compte à rebours."
          : "La prochaine manche commence à la fin du compte à rebours."}
      </p>
    </>
  );
}

const SKIP_LABELS = {
  WRITING: "Terminer l’écriture",
  VOTING: "Terminer le vote",
  RESULTS: "Manche suivante",
};

function RoundControls({
  roomCode,
  round,
  isLastRound,
}: {
  roomCode: string;
  round: RoundState;
  isLastRound: boolean;
}) {
  const control = useControlRound(roomCode);
  const send = (action: "pause" | "resume" | "skip") =>
    control.mutate({ action, roundNumber: round.number, phase: round.phase });

  return (
    <section style={styles.hostControls} aria-label="Commandes de l’hôte">
      <ErrorMessage message={errorMessage(control.error)} />
      <Button
        secondary
        disabled={control.isPending}
        onClick={() => send(round.isPaused ? "resume" : "pause")}
      >
        {round.isPaused ? "Reprendre" : "Mettre en pause"}
      </Button>
      <Button secondary disabled={control.isPending} onClick={() => send("skip")}>
        {round.phase === "RESULTS" && isLastRound
          ? "Afficher l’histoire"
          : SKIP_LABELS[round.phase]}
      </Button>
    </section>
  );
}
