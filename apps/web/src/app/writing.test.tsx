import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoundState } from "@/lib/local-mode/rounds";
import type { StoryTheme } from "@/lib/story/themes";
import { Providers } from "./providers";
import { WritingPhase } from "./writing";

const round: RoundState = {
  number: 1,
  phase: "WRITING",
  remainingMs: 60_000,
  isPaused: false,
  submittedCount: 0,
  expectedSubmissions: 2,
  votedCount: 0,
  expectedVotes: 0,
  mySubmission: { text: "Saved before", isFinal: false },
  myVote: null,
  canVote: false,
  submissions: [],
};

const saved = vi.fn();

function renderEditor(props: {
  remainingMs: number;
  isPaused?: boolean;
  storyTheme?: StoryTheme;
  storyHook?: string;
}) {
  const element = (next: typeof props) => (
    <Providers>
      <WritingPhase
        roomCode="AB23CD"
        story={[]}
        storyTheme={next.storyTheme ?? null}
        storyHook={next.storyHook ?? null}
        round={{ ...round, isPaused: next.isPaused ?? false }}
        remainingMs={next.remainingMs}
      />
    </Providers>
  );
  const { rerender } = render(element(props));
  return (next: typeof props) => rerender(element(next));
}

function type(text: string): void {
  fireEvent.change(screen.getByLabelText("Ta partie de l’histoire"), { target: { value: text } });
}

beforeEach(() => {
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    saved(JSON.parse(String(init.body)).text);
    return Response.json({}, { status: 500 });
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

// Shorter than the autosave delay: the draft is sent at once.
const AT_ONCE = { timeout: 300 };

describe("writing", () => {
  it("starts from the saved draft", () => {
    renderEditor({ remainingMs: 60_000 });

    expect(screen.getByLabelText("Ta partie de l’histoire")).toHaveValue("Saved before");
    expect(screen.getByText("12 / 500 caractères")).toBeInTheDocument();
  });

  it("shows the theme of the story, if the host chose one", () => {
    const update = renderEditor({ remainingMs: 60_000, storyTheme: "christmas" });
    expect(screen.getByText("Thème de l’histoire : Noël")).toBeInTheDocument();

    update({ remainingMs: 60_000 });
    expect(screen.queryByText(/^Thème/)).not.toBeInTheDocument();
  });

  it("shows the hook under the theme, and invites the first writers to start from it", () => {
    const update = renderEditor({
      remainingMs: 60_000,
      storyTheme: "christmas",
      storyHook: "sick-reindeer",
    });
    expect(screen.getByText("Thème de l’histoire : Noël")).toBeInTheDocument();
    expect(screen.getByText("Accroche : Rudolphe est malade le soir de Noël")).toBeInTheDocument();
    expect(screen.getByText(/Pars de l’accroche, ou emmène-la ailleurs\.$/)).toBeInTheDocument();

    // A hook of another theme, or one removed since, is not shown.
    update({ remainingMs: 60_000, storyTheme: "comedy", storyHook: "sick-reindeer" });
    expect(screen.queryByText(/^Accroche/)).not.toBeInTheDocument();
    expect(screen.getByText("C’est toi qui écris le début de l’histoire.")).toBeInTheDocument();
  });

  it("saves the draft at once when the deadline comes", async () => {
    const update = renderEditor({ remainingMs: 60_000 });
    type("Typed at the last second");
    expect(saved).not.toHaveBeenCalled();

    update({ remainingMs: 900 });

    await waitFor(() => expect(saved).toHaveBeenCalledWith("Typed at the last second"), AT_ONCE);
  });

  it("saves the draft at once when the page gets hidden", async () => {
    renderEditor({ remainingMs: 60_000 });
    type("Switching apps");

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => expect(saved).toHaveBeenCalledWith("Switching apps"), AT_ONCE);
  });

  it("locks the text during a pause without losing it, and saves it on resume", async () => {
    const update = renderEditor({ remainingMs: 60_000 });
    type("Before the pause");

    update({ remainingMs: 60_000, isPaused: true });
    const field = screen.getByLabelText("Ta partie de l’histoire");
    expect(field).toBeDisabled();
    expect(field).toHaveValue("Before the pause");

    update({ remainingMs: 60_000 });
    expect(field).toBeEnabled();
    await waitFor(() => expect(saved).toHaveBeenCalledWith("Before the pause"), AT_ONCE);
  });

  it("locks the text when the time is up", () => {
    renderEditor({ remainingMs: 0 });

    expect(screen.getByLabelText("Ta partie de l’histoire")).toBeDisabled();
    expect(screen.getByText(/Temps écoulé/)).toBeInTheDocument();
  });
});
