import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLoopback } from "./lobby";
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
const startGame = vi.fn();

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
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/local/session") return getSession();
    if (url.endsWith("/start")) return startGame(JSON.parse(String(init?.body)));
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

    expect(await screen.findByLabelText("Code de la salle")).toHaveValue("AB23CD");
  });

  it("only shows the link when the browser cannot copy, as over plain http", async () => {
    renderClient();

    expect(await screen.findByText(`${window.location.origin}/?room=AB23CD`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copier le lien" })).toBeNull();
  });

  it("shows the link as a QR code, and says that localhost only works on this computer", async () => {
    renderClient();

    expect(
      await screen.findByRole("img", { name: "Code QR pour rejoindre la salle" }),
    ).toBeVisible();
    expect(window.location.hostname).toBe("localhost");
    expect(screen.getByText(/l’adresse réseau/)).toBeInTheDocument();
  });

  it.each([
    ["localhost", true],
    ["127.0.0.1", true],
    ["[::1]", true],
    ["192.168.1.20", false],
    ["fabulo.example.com", false],
  ])("knows whether %s is only reachable from this computer", (hostname, expected) => {
    expect(isLoopback(hostname)).toBe(expected);
  });

  it("copies the link when the browser allows it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "Copier le lien" }));

    expect(await screen.findByRole("button", { name: "Copié" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?room=AB23CD`);
  });
});

describe("lobby", () => {
  it("starts with the theme chosen by the host, or without any", async () => {
    const host = { ...player, role: "HOST" };
    getSession.mockImplementation(() => Response.json({ roomCode: "AB23CD", player: host }));
    getRoom.mockImplementation(() => Response.json({ ...room, canStart: true, players: [host] }));
    startGame.mockImplementation(() => Response.json({ error: "Nope." }, { status: 500 }));

    renderClient();
    const start = await screen.findByRole("button", { name: "Commencer la partie" });
    const themes = screen.getByLabelText("Thème de l’histoire");
    expect(themes).toHaveDisplayValue("Libre");
    fireEvent.click(start);
    await screen.findByText("Nope.");
    expect(startGame).toHaveBeenLastCalledWith(expect.objectContaining({ storyTheme: null }));

    fireEvent.change(themes, { target: { value: "christmas" } });
    expect(themes).toHaveDisplayValue("Noël");
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    await waitFor(() =>
      expect(startGame).toHaveBeenLastCalledWith({
        roundCount: 3,
        writingSeconds: 120,
        votingSeconds: 60,
        storyTheme: "christmas",
      }),
    );
  });

  it("shows the player ready at once, and goes back if the server refuses", async () => {
    let answer: (response: Response) => void = () => {};
    setReady.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)));

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "Je suis prêt" }));
    expect(await screen.findByText("Prêt")).toBeInTheDocument();

    answer(Response.json({ error: "Nope.", code: "INTERNAL_ERROR" }, { status: 500 }));
    expect(await screen.findByText("Pas prêt")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Nope.");
  });

  it("refreshes when the player comes back, and survives a failing server", async () => {
    renderClient();
    await screen.findByText("Pas prêt");
    getRoom.mockClear();
    getRoom.mockImplementation(() => Response.json({}, { status: 500 }));

    window.dispatchEvent(new Event("visibilitychange"));

    // Less than the polling interval.
    await waitFor(() => expect(getRoom).toHaveBeenCalled(), { timeout: 500 });
    expect(await screen.findByText("Pas prêt")).toBeInTheDocument();
  });
});
