import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IllustrationLab } from "./illustration-lab";

const cost = { attempts: 1, durationMs: 2_000, inputTokens: 10, outputTokens: 5 };

type Body = { imagePrompt: string; reference: string | null } & Record<string, unknown>;

/** Stands in for the server, and records the drawings asked for. */
function stubServer({ failOn = "" } = {}) {
  const draws: Body[] = [];
  const stories: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (
        (init.headers as Record<string, string>)["Authorization"] !== `Bearer ${btoa("secret")}`
      ) {
        return Response.json({ error: "Le mot de passe n’est pas valide." }, { status: 401 });
      }
      const body = init.body ? JSON.parse(String(init.body)) : null;
      if (url.endsWith("/story")) {
        stories.push(body);
        return Response.json({
          title: "Le phare",
          artDirection: "Palette bleue",
          sections: body.passages.map((text: string) => ({ text, imagePrompt: `Vue : ${text}` })),
          ...cost,
        });
      }
      if (url.endsWith("/draw")) {
        draws.push(body);
        return body.imagePrompt === failOn
          ? Response.json({ error: "La génération a échoué (REFUSED, 1 essai)." }, { status: 502 })
          : Response.json({ svg: `svg of ${body.imagePrompt}`, image: "<svg/>", ...cost });
      }
      return Response.json({ provider: "claude", model: "claude-test", style: "Gouache" });
    }),
  );
  return { draws, stories };
}

async function enter(password = "secret") {
  render(<IllustrationLab />);
  fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Entrer" }));
}

async function writeTexts(value: string) {
  fireEvent.change(await screen.findByLabelText(/^Textes/), { target: { value } });
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("IllustrationLab", () => {
  it("asks for the password, then keeps it for the tab", async () => {
    stubServer();
    await enter("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent("Le mot de passe n’est pas valide.");
    expect(screen.queryByLabelText(/^Textes/)).not.toBeInTheDocument();
    cleanup();

    await enter();
    expect(await screen.findByText(/claude-test/)).toBeInTheDocument();
    cleanup();

    render(<IllustrationLab />);
    expect(await screen.findByText(/claude-test/)).toBeInTheDocument();
  });

  it("makes a whole series as at the end of a game", async () => {
    const { draws, stories } = stubServer();
    await enter();
    await writeTexts("Un\n\nDeux\n\n\nTrois");
    press("Comme en fin de partie");

    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(3));

    expect(stories).toEqual([{ passages: ["Un", "Deux", "Trois"], theme: null }]);
    expect(draws.map(({ imagePrompt, reference }) => [imagePrompt, reference])).toEqual([
      ["Vue : Un", null],
      ["Vue : Deux", "svg of Vue : Un"],
      ["Vue : Trois", "svg of Vue : Un"],
    ]);
    expect(draws[0]).toMatchObject({ artDirection: "Palette bleue", style: "Gouache", text: "Un" });
    expect(screen.getByRole("heading", { name: "Le phare" })).toBeInTheDocument();
  });

  it("draws descriptions as they are, then one again after an edit", async () => {
    const { draws, stories } = stubServer();
    await enter();
    await writeTexts("Un chat\n\nUn chien");
    fireEvent.change(screen.getByLabelText("Consignes de style"), { target: { value: "Encre" } });
    press("Dessiner ces textes tels quels");
    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(2));

    const second = screen.getAllByRole("listitem")[1]!;
    fireEvent.change(within(second).getByLabelText(/^Description/), {
      target: { value: "Un loup" },
    });
    fireEvent.click(within(second).getByRole("button", { name: "Redessiner" }));
    await waitFor(() => expect(draws).toHaveLength(3));

    expect(stories).toEqual([]);
    expect(draws[2]).toMatchObject({
      imagePrompt: "Un loup",
      text: "",
      style: "Encre",
      reference: "svg of Un chat",
    });
  });

  it("shows why a drawing failed and draws the others", async () => {
    stubServer({ failOn: "Un chat" });
    await enter();
    await writeTexts("Un chat\n\nUn chien");
    press("Dessiner ces textes tels quels");

    expect(await screen.findByRole("alert")).toHaveTextContent("REFUSED");
    expect(await screen.findByRole("img", { name: "Un chien" })).toBeInTheDocument();
  });

  it("refuses more texts than a game has rounds", async () => {
    stubServer();
    await enter();
    await writeTexts(Array(11).fill("Un").join("\n\n"));

    expect(screen.getByRole("button", { name: "Comme en fin de partie" })).toBeDisabled();
  });
});
