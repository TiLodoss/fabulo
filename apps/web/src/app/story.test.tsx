import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameState } from "@/lib/local-mode/rounds";
import { Providers } from "./providers";
import { FinishedStory } from "./story";

type FinalStory = NonNullable<GameState["finalStory"]>;

const story = [
  { roundNumber: 1, text: "A baker never slept.", author: "Ada" },
  { roundNumber: 2, text: "A dragon knocked.", author: "Nova" },
];

const sections: FinalStory["sections"] = [
  {
    position: 1,
    roundNumber: 1,
    text: "A baker never slept.",
    author: "Ada",
    imageUrl: "/api/local/rooms/AB23CD/illustrations/1?v=1",
    imageAlt: "A baker under the moon",
    isFallback: false,
  },
  {
    position: 2,
    roundNumber: 2,
    text: "One night, a dragon knocked.",
    author: "Nova",
    imageUrl: null,
    imageAlt: "A dragon at the door",
    isFallback: true,
  },
];

const ready: FinalStory = {
  status: "READY",
  title: "The night bakery",
  provider: "claude",
  sections,
  exportUrl: "/api/local/rooms/AB23CD/story/export",
  canRetry: false,
};

function show(finalStory: FinalStory | null, isHost = false) {
  render(
    <Providers>
      <FinishedStory
        roomCode="AB23CD"
        game={{ roundCount: 2, storyTheme: null, storyHook: null, story, round: null, finalStory }}
        isHost={isHost}
      />
    </Providers>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the final story", () => {
  it("shows the winning pieces while the text is being written", () => {
    show({ ...ready, status: "GENERATING", title: null, sections: [], exportUrl: null });

    expect(screen.getByRole("heading", { name: "L’histoire" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Écriture de l’histoire finale…");
    expect(screen.getByText("A dragon knocked.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows the sections, then their illustrations as they come", () => {
    show({ ...ready, status: "GENERATING" });

    expect(screen.getByRole("heading", { name: "The night bakery" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Dessin des illustrations…");
    expect(screen.getByRole("img", { name: "A baker under the moon" })).toHaveAttribute(
      "src",
      sections[0]!.imageUrl,
    );
    expect(screen.getByText("Dessin en cours…")).toBeInTheDocument();
    expect(screen.getByText("One night, a dragon knocked.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("offers the download once ready", () => {
    show(ready);

    expect(screen.getByRole("status")).toHaveTextContent("La partie est terminée.");
    expect(screen.getByRole("link", { name: "Télécharger l’histoire" })).toHaveAttribute(
      "href",
      ready.exportUrl,
    );
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
  });

  it("lets the host retry the parts that failed", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      requests.push(url);
      return Response.json({}, { status: 500 });
    });
    show({ ...ready, canRetry: true }, true);

    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    await waitFor(() => expect(requests).toContain("/api/local/rooms/AB23CD/story/retry"));
  });

  it("says when there is no story", () => {
    show({ ...ready, status: "EMPTY", title: null, sections: [], exportUrl: null });

    expect(
      screen.getByText("Personne n’a rien écrit : il n’y a pas d’histoire cette fois-ci."),
    ).toBeVisible();
  });
});
