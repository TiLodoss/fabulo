import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalModeClient } from "./local-mode-client";
import { Providers } from "./providers";

const player = { id: "guest-id", username: "Nova", role: "PLAYER" };
const room = {
  roomCode: "AB23CD",
  status: "OPEN",
  minPlayers: 2,
  canStart: false,
  players: [{ ...player, isReady: false, isOnline: true }],
};

const getSession = vi.fn();
const getRoom = vi.fn();
const setReady = vi.fn();

function renderClient(): void {
  render(
    <Providers>
      <LocalModeClient />
    </Providers>,
  );
}

beforeEach(() => {
  getSession.mockImplementation(() => Response.json({ roomCode: "AB23CD", player }));
  getRoom.mockImplementation(() => Response.json(room));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/local/session") return getSession();
    return url.endsWith("/ready") ? setReady() : getRoom();
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("room sharing", () => {
  it("prefills the room code from a shared link", async () => {
    getSession.mockImplementation(() => Response.json({}, { status: 401 }));
    window.history.replaceState(null, "", "/?room=ab23cd");

    renderClient();

    expect(await screen.findByLabelText("Room code")).toHaveValue("AB23CD");
  });

  it("only shows the link when the browser cannot copy, as over plain http", async () => {
    renderClient();

    expect(await screen.findByText(`${window.location.origin}/?room=AB23CD`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
  });

  it("copies the link when the browser allows it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?room=AB23CD`);
  });
});

describe("lobby", () => {
  it("shows the player ready at once, and goes back if the server refuses", async () => {
    let answer: (response: Response) => void = () => {};
    setReady.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)));

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "I'm ready" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();

    answer(Response.json({ error: "Nope.", code: "INTERNAL_ERROR" }, { status: 500 }));
    expect(await screen.findByText("Not ready")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Nope.");
  });

  it("refreshes when the player comes back, and survives a failing server", async () => {
    renderClient();
    await screen.findByText("Not ready");
    getRoom.mockClear();
    getRoom.mockImplementation(() => Response.json({}, { status: 500 }));

    window.dispatchEvent(new Event("visibilitychange"));

    // Less than the polling interval.
    await waitFor(() => expect(getRoom).toHaveBeenCalled(), { timeout: 500 });
    expect(await screen.findByText("Not ready")).toBeInTheDocument();
  });
});
