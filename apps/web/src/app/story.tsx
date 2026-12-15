import type { GameState } from "@/lib/local-mode/rounds";
import { styles } from "./styles";

type Story = GameState["story"];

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

/** The end of the game. Sprint 05 adds a title and illustrations here. */
export function FinishedStory({ story }: { story: Story }) {
  return (
    <>
      <h1 style={styles.title}>The story</h1>
      <p style={styles.caption} role="status">
        The game is over.
      </p>
      {story.length > 0 ? (
        <StoryParts story={story} />
      ) : (
        <p>Nobody wrote anything, so there is no story this time.</p>
      )}
    </>
  );
}
