"use client";

import { type CSSProperties, type FormEvent, useEffect, useState } from "react";
import type { LabConfig, LabDrawing, LabStory } from "@/lib/admin/illustrations";
import { forEachLimited } from "@/lib/for-each-limited";
import { ILLUSTRATION_MODELS, type IllustrationModelKey } from "@/lib/story/models";
import { STORY_THEMES, type StoryTheme } from "@/lib/story/themes";
import { styles } from "../../styles";
import { Button, ErrorMessage } from "../../ui";

const PASSWORD_KEY = "fabulo-admin-password";
const MAX_SCENES = 10;
/** As in a game: the first drawing alone, then the others next to each other. */
const DRAWING_CONCURRENCY = 3;

const SAMPLES = [
  "La gardienne du phare n’avait parlé à personne depuis l’automne. Ce soir-là, une barque vide s’est échouée sous sa fenêtre.",
  "Au fond de la barque, elle a trouvé une lanterne encore allumée et une carte du village, dessinée avant sa construction.",
  "En suivant la carte jusqu’à la place du marché, elle a compris que toutes les maisons l’attendaient, portes ouvertes.",
];

const lab = {
  wide: { ...styles.card, maxWidth: "76rem", margin: "0 auto 1.25rem" },
  scenes: {
    maxWidth: "78rem",
    margin: "0 auto",
    padding: 0,
    listStyle: "none",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 24rem), 1fr))",
    gap: "1rem",
  },
  row: { display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" },
  version: {
    border: "1px solid currentColor",
    borderRadius: "0.5rem",
    padding: "0.25rem 0.6rem",
    font: "inherit",
    fontSize: "0.85rem",
    color: "inherit",
    background: "none",
    cursor: "pointer",
  },
  shownVersion: { fontWeight: 700, boxShadow: "inset 0 0 0 1px currentColor" },
} satisfies Record<string, CSSProperties>;

/** A drawing with what made it, so that the models can be compared on the same scene. */
type Version = LabDrawing & { label: string; model: IllustrationModelKey | "" };

type Scene = {
  id: number;
  /** The passage of the story. Empty for a scene described directly. */
  text: string;
  imagePrompt: string;
  versions: Version[];
  /** Index of the version shown. */
  shown: number;
  isDrawing: boolean;
  error: string | null;
};

let lastId = 0;

function newScene(scene: Partial<Scene> = {}): Scene {
  lastId += 1;
  return {
    id: lastId,
    text: "",
    imagePrompt: "",
    versions: [],
    shown: 0,
    isDrawing: false,
    error: null,
    ...scene,
  };
}

class LabError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(password: string, path = "", body?: unknown): Promise<T> {
  // Headers only carry Latin-1 text, hence the encoding.
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(password)));
  const response = await fetch(`/api/admin/illustrations${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${encoded}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new LabError(payload?.error ?? "Le serveur n’a pas répondu.", response.status);
  }

  return payload as T;
}

const messageOf = (error: unknown) =>
  error instanceof LabError ? error.message : "Le serveur est injoignable.";

const describeCost = ({ attempts, durationMs, inputTokens, outputTokens }: LabDrawing | LabStory) =>
  `${attempts > 1 ? `${attempts} essais · ` : ""}${Math.round(durationMs / 1_000)} s · ${inputTokens.toLocaleString("fr-CA")} jetons lus · ${outputTokens.toLocaleString("fr-CA")} jetons écrits`;

/** Null when the price is unknown: the model comes from the server settings. */
function priceOf({ model, inputTokens, outputTokens }: Version): string | null {
  if (!model) return null;
  const { input, output } = ILLUSTRATION_MODELS[model];
  const dollars = (inputTokens * input + outputTokens * output) / 1_000_000;
  return `≈ ${dollars.toLocaleString("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} $ US`;
}

const shownVersion = (scene: Scene | undefined) => scene?.versions[scene.shown];

export function IllustrationLab() {
  const [session, setSession] = useState<{ password: string; config: LabConfig } | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  const open = async (candidate: string) => {
    setError(undefined);
    try {
      const config = await call<LabConfig>(candidate);
      sessionStorage.setItem(PASSWORD_KEY, candidate);
      setSession({ password: candidate, config });
    } catch (failure) {
      sessionStorage.removeItem(PASSWORD_KEY);
      setError(messageOf(failure));
    }
  };

  // The password is kept for the tab, so that a reload does not ask for it again.
  useEffect(() => {
    const saved = sessionStorage.getItem(PASSWORD_KEY);
    if (saved) void open(saved);
  }, []);

  return (
    <main style={styles.page}>
      <header style={styles.heroCard}>
        <p style={styles.eyebrow}>Administration</p>
        <h1 style={styles.title}>Essais d’illustrations</h1>
        <p style={styles.subtitle}>
          {session
            ? session.config.provider === "claude"
              ? `Histoire par ${session.config.model}, dessins par ${session.config.illustrationModel}. Chaque essai utilise les crédits de la clé d’API.`
              : "Aucune clé d’API n’est configurée : seuls les paysages hors ligne sont disponibles."
            : "Génère des illustrations sans jouer de partie."}
        </p>
      </header>
      <ErrorMessage message={error} />

      {session ? (
        <Workbench password={session.password} config={session.config} />
      ) : (
        <form
          style={{ ...styles.card, maxWidth: "24rem", margin: "0 auto" }}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void open(password);
          }}
        >
          <label style={styles.label}>
            Mot de passe
            <input
              type="password"
              autoComplete="current-password"
              style={styles.input}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={password === ""}>
            Entrer
          </Button>
        </form>
      )}
    </main>
  );
}

function Workbench({ password, config }: { password: string; config: LabConfig }) {
  const defaultStyle = config.style;
  const [model, setModel] = useState<IllustrationModelKey | "">("");
  const [passages, setPassages] = useState(SAMPLES.join("\n\n"));
  const [theme, setTheme] = useState<StoryTheme | "">("");
  const [style, setStyle] = useState(defaultStyle);
  const [artDirection, setArtDirection] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  const [storyCost, setStoryCost] = useState<string | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const texts = passages
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
  const isTooLong = texts.length > MAX_SCENES;
  const isDrawing = scenes.some((scene) => scene.isDrawing);

  const update = (id: number, change: Partial<Scene>) =>
    setScenes((current) =>
      current.map((scene) => (scene.id === id ? { ...scene, ...change } : scene)),
    );

  /** Returns the drawing, or null when it failed. */
  const draw = async (scene: Scene, sheet: string, reference: string | null) => {
    update(scene.id, { isDrawing: true, error: null });
    try {
      const drawing = await call<LabDrawing>(password, "/draw", {
        text: scene.text,
        imagePrompt: scene.imagePrompt,
        artDirection: sheet,
        style,
        reference,
        model: model || null,
      });
      const version: Version = {
        ...drawing,
        model,
        label: model ? ILLUSTRATION_MODELS[model].label : "Réglage du serveur",
      };
      setScenes((current) =>
        current.map((entry) =>
          entry.id === scene.id
            ? {
                ...entry,
                versions: [...entry.versions, version],
                shown: entry.versions.length,
                isDrawing: false,
              }
            : entry,
        ),
      );
      return drawing;
    } catch (failure) {
      update(scene.id, { error: messageOf(failure), isDrawing: false });
      return null;
    }
  };

  const drawAll = async (list: Scene[], sheet: string) => {
    const [first, ...others] = list;
    if (!first) return;
    const reference = (await draw(first, sheet, null))?.svg ?? null;
    await forEachLimited(others, DRAWING_CONCURRENCY, async (scene) => {
      await draw(scene, sheet, reference);
    });
  };

  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setIsBusy(false);
    }
  };

  const composeScenes = async () => {
    const story = await call<LabStory>(password, "/story", {
      passages: texts,
      theme: theme || null,
    });
    const list = story.sections.map((section) => newScene(section));
    setTitle(story.title);
    setArtDirection(story.artDirection ?? "");
    setStoryCost(describeCost(story));
    setScenes(list);
    return { list, sheet: story.artDirection ?? "" };
  };

  /** The texts are the descriptions themselves: no story, and the sheet stays as typed. */
  const describeScenes = () => {
    const list = texts.map((imagePrompt) => newScene({ imagePrompt }));
    setTitle(null);
    setStoryCost(null);
    setScenes(list);
    return list;
  };

  const isLocked = isBusy || isDrawing;
  const cannotStart = isLocked || texts.length === 0 || isTooLong;

  return (
    <>
      <section style={lab.wide} aria-label="Essai">
        <label style={styles.label}>
          Textes, séparés par une ligne vide (un dessin par texte, {MAX_SCENES} au plus)
          <textarea
            style={styles.textarea}
            rows={9}
            value={passages}
            onChange={(event) => setPassages(event.target.value)}
          />
        </label>
        {isTooLong ? (
          <p style={styles.caption}>
            {texts.length} textes&nbsp;: il y en a trop, {MAX_SCENES} au plus.
          </p>
        ) : null}
        <label style={styles.label}>
          Thème (pour les passages d’histoire)
          <select
            style={styles.input}
            value={theme}
            onChange={(event) => setTheme(event.target.value as StoryTheme | "")}
          >
            <option value="">Libre</option>
            {Object.entries(STORY_THEMES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {config.provider === "claude" ? (
          <label style={styles.label}>
            Modèle des dessins (l’histoire garde le sien)
            <select
              style={styles.input}
              value={model}
              disabled={isLocked}
              onChange={(event) => setModel(event.target.value as IllustrationModelKey | "")}
            >
              <option value="">Réglage du serveur ({config.illustrationModel})</option>
              {Object.entries(ILLUSTRATION_MODELS).map(([key, { label, input, output }]) => (
                <option key={key} value={key}>
                  {label} – {input.toLocaleString("fr-CA")} $ / {output.toLocaleString("fr-CA")} $
                  par million de jetons
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div style={lab.row}>
          <Button
            disabled={cannotStart}
            onClick={() =>
              run(async () => {
                const { list, sheet } = await composeScenes();
                await drawAll(list, sheet);
              })
            }
          >
            Comme en fin de partie
          </Button>
          <Button
            secondary
            disabled={cannotStart}
            onClick={() => run(async () => void (await composeScenes()))}
          >
            Préparer les scènes sans dessiner
          </Button>
          <Button
            secondary
            disabled={cannotStart}
            onClick={() => run(() => drawAll(describeScenes(), artDirection))}
          >
            Dessiner ces textes tels quels
          </Button>
        </div>
        <p style={styles.caption}>
          «&nbsp;Comme en fin de partie&nbsp;» traite les textes comme les passages gagnants.
          «&nbsp;Tels quels&nbsp;» les utilise directement comme descriptions d’images.
        </p>
        <ErrorMessage message={error} />
      </section>

      <section style={lab.wide} aria-label="Style">
        <details>
          <summary>Style maison (pour cet essai seulement)</summary>
          <label style={styles.label}>
            Consignes de style
            <textarea
              style={styles.textarea}
              rows={16}
              value={style}
              onChange={(event) => setStyle(event.target.value)}
            />
          </label>
          <div style={lab.row}>
            <Button
              secondary
              disabled={style === defaultStyle}
              onClick={() => setStyle(defaultStyle)}
            >
              Rétablir
            </Button>
            <span style={styles.caption}>
              Pour le garder, le copier dans ILLUSTRATION_STYLE (apps/web/src/lib/story/prompts.ts).
            </span>
          </div>
        </details>
        <label style={styles.label}>
          Fiche visuelle de l’histoire (palette, personnages, lieux)
          <textarea
            style={styles.textarea}
            rows={8}
            value={artDirection}
            onChange={(event) => setArtDirection(event.target.value)}
          />
        </label>
      </section>

      {scenes.length > 0 ? (
        <>
          <section style={lab.wide} aria-label="Série">
            {title ? <h2 style={styles.cardTitle}>{title}</h2> : null}
            {storyCost ? <p style={styles.caption}>Histoire&nbsp;: {storyCost}</p> : null}
            <div style={lab.row}>
              <Button
                secondary
                disabled={isLocked}
                onClick={() => run(() => drawAll(scenes, artDirection))}
              >
                Dessiner toute la série
              </Button>
              <span style={styles.caption}>
                Change de modèle puis redessine&nbsp;: chaque scène garde ses versions.
              </span>
            </div>
          </section>
          <ol style={lab.scenes} aria-label="Scènes">
            {scenes.map((scene, index) => {
              const version = shownVersion(scene);
              return (
                <li key={scene.id} style={styles.card}>
                  <div style={styles.illustration}>
                    {version ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`data:image/svg+xml,${encodeURIComponent(version.image)}`}
                        alt={scene.imagePrompt}
                        style={{
                          ...styles.illustrationImage,
                          ...(scene.isDrawing && { opacity: 0.35 }),
                        }}
                      />
                    ) : (
                      <span style={styles.caption}>
                        {scene.isDrawing ? "Dessin en cours…" : "Pas encore dessinée"}
                      </span>
                    )}
                  </div>
                  {scene.versions.length > 1 ? (
                    <div
                      style={lab.row}
                      role="group"
                      aria-label={`Versions de la scène ${index + 1}`}
                    >
                      {scene.versions.map(({ label }, position) => (
                        <button
                          key={position}
                          type="button"
                          aria-pressed={position === scene.shown}
                          style={{
                            ...lab.version,
                            ...(position === scene.shown && lab.shownVersion),
                          }}
                          onClick={() => update(scene.id, { shown: position })}
                        >
                          {position + 1}. {label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <p style={styles.caption} role="status">
                    {scene.isDrawing
                      ? "Dessin en cours…"
                      : version
                        ? [
                            version.label,
                            describeCost(version),
                            priceOf(version),
                            `${Math.round(version.svg.length / 1_000)} Ko`,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : null}
                  </p>
                  <ErrorMessage message={scene.error ?? undefined} />
                  {scene.text ? <p style={styles.storyText}>{scene.text}</p> : null}
                  <label style={styles.label}>
                    Description de la scène {index + 1}
                    <textarea
                      style={styles.textarea}
                      rows={5}
                      value={scene.imagePrompt}
                      onChange={(event) => update(scene.id, { imagePrompt: event.target.value })}
                    />
                  </label>
                  <Button
                    secondary
                    disabled={isLocked || scene.imagePrompt.trim() === ""}
                    onClick={() =>
                      void draw(
                        scene,
                        artDirection,
                        index === 0 ? null : (shownVersion(scenes[0])?.svg ?? null),
                      )
                    }
                  >
                    Redessiner
                  </Button>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
    </>
  );
}
