import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalModeClient } from "./local-mode-client";

describe("room sharing", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", "/");
  });

  it("prefills the room code from a shared link", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}, { status: 401 }));
    window.history.replaceState(null, "", "/?room=ab23cd");

    render(<LocalModeClient />);

    expect(await screen.findByText("No active local session")).toBeInTheDocument();
    expect(screen.getByLabelText("Room code")).toHaveValue("AB23CD");
  });

  it("shows a shareable link in the lobby", async () => {
    const player = { id: "host-id", username: "Captain", role: "HOST" };
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url === "/api/local/session"
          ? { roomCode: "AB23CD", sessionExpiresAt: new Date().toISOString(), player }
          : { roomCode: "AB23CD", players: [player] },
      ),
    );

    render(<LocalModeClient />);

    expect(
      await screen.findByText(`Share this link: ${window.location.origin}/?room=AB23CD`),
    ).toBeInTheDocument();
  });
});
