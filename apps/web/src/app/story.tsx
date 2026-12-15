import { errorMessage, useRetryStory } from "@/lib/local-mode/queries";
import type { GameState } from "@/lib/local-mode/rounds";
import { styles } from "./styles";
import { Button, ErrorMessage } from "./ui";

type Story = GameState["story"];
type FinalStory = NonNullable<GameState["finalStory"]>;

export function StoryParts({ story }: { story: Story }) {
  return (
    <ol style={styles.story}>
      {story.map((part) => (
        <li key={part.roundNumber} style={styles.storyPart}>
          <p style={styles.storyText}>{part.text}</p>
          <p style={styles.caption}>{part.author}</p>
        </li>
      ))}
    </ol>
  );
}

/** The end of the game: the story, written then illustrated progressively. */
export function FinishedStory({
  roomCode,
  game,
  isHost,
}: {
  roomCode: string;
  game: GameState;
  isHost: boolean;
}) {
  const final = game.finalStory;

  if (!final || final.status === "EMPTY" || game.story.length === 0) {
    return (
      <>
        <h1 style={styles.title}>The story</h1>
        <p style={styles.caption} role="status">
          The game is over.
        </p>
        <p>Nobody wrote anything, so there is no story this time.</p>
      </>
    );
  }

  const isGenerating = final.status === "GENERATING";

  return (
    <>
      <h1 style={styles.title}>{final.title ?? "The story"}</h1>
      <p style={styles.caption} role="status">
        {!isGenerating
          ? "The game is over."
          : final.title
            ? "Drawing the illustrations…"
            : "Writing the final story…"}
      </p>

      {final.sections.length > 0 ? (
        <Sections sections={final.sections} />
      ) : (
        // The winning pieces as they are, until the final text is ready.
        <StoryParts story={game.story} />
      )}

      {final.exportUrl && !isGenerating ? (
        <a href={final.exportUrl} download style={styles.linkButton}>
          Download the story
        </a>
      ) : null}
      {isHost && final.canRetry ? <RetryStory roomCode={roomCode} /> : null}
    </>
  );
}

function Sections({ sections }: { sections: FinalStory["sections"] }) {
  return (
    <ol style={styles.finalStory} aria-label="Story">
      {sections.map((section) => (
        <li key={section.position} style={styles.storySection}>
          {/* Fixed proportions: nothing moves when the illustration arrives. */}
          <div style={styles.illustration}>
            {section.imageUrl ? (
              // A plain image on purpose: an SVG cannot run anything there, and the route needs the
              // session cookie, which the image optimizer would not send.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={section.imageUrl} alt={section.imageAlt} style={styles.illustrationImage} />
            ) : (
              <span style={styles.caption}>Drawing…</span>
            )}
          </div>
          <p style={styles.storyText}>{section.text}</p>
          <p style={styles.caption}>{section.author}</p>
        </li>
      ))}
    </ol>
  );
}

function RetryStory({ roomCode }: { roomCode: string }) {
  const retry = useRetryStory(roomCode);

  return (
    <section style={styles.retry} aria-label="Host controls">
      <ErrorMessage message={errorMessage(retry.error)} />
      <p style={styles.caption}>Some parts could not be generated and were made simpler.</p>
      <Button secondary disabled={retry.isPending} onClick={() => retry.mutate()}>
        Try again
      </Button>
    </section>
  );
}
