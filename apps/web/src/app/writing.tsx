import { useEffect, useState } from "react";
import { errorMessage, useSaveSubmission } from "@/lib/local-mode/queries";
import type { GameState, RoundState } from "@/lib/local-mode/rounds";
import { STORY_THEMES } from "@/lib/story/themes";
import { useAutosave } from "@/lib/use-autosave";
import { StoryParts } from "./story";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

const MAX_LENGTH = 500;
/** Saves the draft this close to the deadline: the server still accepts it for 2 more seconds. */
const LAST_SAVE_MS = 1_000;

type Props = {
  roomCode: string;
  story: GameState["story"];
  storyTheme: GameState["storyTheme"];
  round: RoundState;
  remainingMs: number;
};

export function WritingPhase({ roomCode, story, storyTheme, round, remainingMs }: Props) {
  return (
    <>
      {storyTheme ? (
        <p style={styles.banner}>Thème de l’histoire&nbsp;: {STORY_THEMES[storyTheme]}</p>
      ) : null}
      {story.length > 0 ? (
        <section aria-label="L’histoire jusqu’ici">
          <h2 style={styles.sectionTitle}>L’histoire jusqu’ici</h2>
          <StoryParts story={story} />
        </section>
      ) : (
        <p style={styles.caption}>C’est toi qui écris le début de l’histoire.</p>
      )}
      {round.mySubmission?.isFinal ? (
        <>
          <p style={styles.textCard}>{round.mySubmission.text}</p>
          <p style={styles.caption}>
            Texte envoyé. En attente des autres&nbsp;: {round.submittedCount}{" "}
            {round.submittedCount > 1 ? "textes reçus" : "texte reçu"} sur{" "}
            {round.expectedSubmissions}.
          </p>
        </>
      ) : (
        <Editor roomCode={roomCode} round={round} remainingMs={remainingMs} />
      )}
    </>
  );
}

function Editor({ roomCode, round, remainingMs }: Omit<Props, "story" | "storyTheme">) {
  // The server text only fills the field on load: it never replaces what is being typed.
  const [savedText] = useState(round.mySubmission?.text ?? "");
  const [text, setText] = useState(savedText);
  const saveDraft = useSaveSubmission(roomCode);
  const submit = useSaveSubmission(roomCode);
  const { change, flush } = useAutosave(savedText, (draft) =>
    saveDraft.mutateAsync({ roundNumber: round.number, text: draft, final: false }),
  );
  const isEnding = !round.isPaused && remainingMs <= LAST_SAVE_MS;
  const isTimeUp = !round.isPaused && remainingMs === 0;
  const isLocked = round.isPaused || isTimeUp || submit.isPending;

  // Saves at once when the deadline comes close, and on resume (a save is refused during a pause).
  useEffect(() => {
    if (!round.isPaused) {
      void flush();
    }
  }, [isEnding, round.isPaused, flush]);

  useEffect(() => {
    const flushWhenHidden = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => document.removeEventListener("visibilitychange", flushWhenHidden);
  }, [flush]);

  return (
    <>
      <ErrorMessage message={errorMessage(submit.error)} />
      <label style={styles.label}>
        Ta partie de l’histoire
        <textarea
          style={styles.textarea}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            change(event.target.value, isEnding ? 0 : undefined);
          }}
          maxLength={MAX_LENGTH}
          rows={6}
          disabled={isLocked}
          aria-describedby="text-length"
        />
      </label>
      <p id="text-length" style={styles.caption}>
        {isTimeUp ? "Temps écoulé. " : ""}
        {text.length} / {MAX_LENGTH} caractères
      </p>
      <Button
        disabled={isLocked || !text.trim()}
        onClick={() => submit.mutate({ roundNumber: round.number, text, final: true })}
      >
        Envoyer
      </Button>
    </>
  );
}
