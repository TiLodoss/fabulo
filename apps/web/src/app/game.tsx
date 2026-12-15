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

const PHASE_LABELS = { WRITING: "Writing", VOTING: "Voting", RESULTS: "Results" };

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
            Round {round.number} of {game.roundCount}: {PHASE_LABELS[round.phase]}
            {round.isPaused ? " (paused)" : ""}
          </h1>
        </div>
        <span
          style={{ ...styles.countdown, ...(remainingMs <= 10_000 && styles.warningTag) }}
          data-testid="countdown"
        >
          {formatCountdown(remainingMs)}
        </span>
      </div>
      {round.isPaused ? <p style={styles.banner}>The host paused the game.</p> : null}

      {/* Keyed on the round: nothing typed or chosen in a round can show up in the next one. */}
      {round.phase === "WRITING" ? (
        <WritingPhase
          key={round.number}
          roomCode={roomCode}
          story={game.story}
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
          ? "Vote for the text you like best. Authors are revealed after the vote."
          : `${round.votedCount} of ${round.expectedVotes} players have voted.`}
      </p>
      <ul style={styles.texts} aria-label="Texts">
        {round.submissions.map((submission) => (
          <li
            key={submission.id}
            style={{
              ...styles.textCard,
              ...(submission.id === round.myVote && styles.chosenCard),
            }}
          >
            <p style={styles.storyText}>{submission.text}</p>
            {submission.isMine ? <span style={styles.tag}>Your text</span> : null}
            {submission.id === round.myVote ? (
              <span style={{ ...styles.tag, ...styles.positiveTag }}>Your vote</span>
            ) : null}
            {/* Shown but disabled during a pause, so that the choice stays where it was. */}
            {(round.canVote || (round.isPaused && !round.myVote)) && !submission.isMine ? (
              <Button
                disabled={vote.isPending || round.isPaused}
                onClick={() =>
                  vote.mutate({ roundNumber: round.number, submissionId: submission.id })
                }
              >
                Vote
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
      {round.submissions.length === 0 ? <p>Nobody wrote anything this round.</p> : null}
      <ol style={styles.texts} aria-label="Results">
        {round.submissions.map((submission) => (
          <li
            key={submission.id}
            style={{ ...styles.textCard, ...(submission.isWinner && styles.winnerCard) }}
          >
            <p style={styles.storyText}>{submission.text}</p>
            <p style={styles.caption}>
              {submission.author}
              {submission.isMine ? " (you)" : ""}
              {hasVote
                ? ` · ${submission.voteCount} vote${submission.voteCount === 1 ? "" : "s"}`
                : ""}
            </p>
            {submission.isWinner ? (
              <span style={{ ...styles.tag, ...styles.positiveTag }}>Winner</span>
            ) : null}
          </li>
        ))}
      </ol>
      <p style={styles.caption}>
        {isLastRound
          ? "The story is revealed when the time is up."
          : "The next round starts when the time is up."}
      </p>
    </>
  );
}

const SKIP_LABELS = { WRITING: "End writing", VOTING: "End voting", RESULTS: "Next round" };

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
    <section style={styles.hostControls} aria-label="Host controls">
      <ErrorMessage message={errorMessage(control.error)} />
      <Button
        secondary
        disabled={control.isPending}
        onClick={() => send(round.isPaused ? "resume" : "pause")}
      >
        {round.isPaused ? "Resume" : "Pause"}
      </Button>
      <Button secondary disabled={control.isPending} onClick={() => send("skip")}>
        {round.phase === "RESULTS" && isLastRound ? "Show the story" : SKIP_LABELS[round.phase]}
      </Button>
    </section>
  );
}
