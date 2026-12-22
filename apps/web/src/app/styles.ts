import type { CSSProperties } from "react";
import { christmasStyles } from "./christmas";
import { THEME, type Theme } from "./theme";

const eyebrow = {
  margin: 0,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  fontSize: "0.75rem",
  color: "#376053",
} satisfies CSSProperties;

const title = {
  margin: "0.35rem 0 0",
  fontSize: "clamp(1.9rem, 4vw, 2.7rem)",
  fontFamily: "Space Grotesk, Manrope, sans-serif",
} satisfies CSSProperties;

export const baseStyles = {
  page: {
    // Its own stacking context, so that decorations fit between the background and the content.
    isolation: "isolate",
    boxSizing: "border-box",
    minHeight: "100vh",
    padding: "2rem 1.25rem 4rem",
    color: "#10211b",
    background:
      "radial-gradient(circle at 10% 20%, rgba(233,255,196,0.65), transparent 45%), radial-gradient(circle at 80% 10%, rgba(255,205,168,0.6), transparent 40%), linear-gradient(165deg, #f7fbef 0%, #e4f2ff 100%)",
    fontFamily: "Manrope, Avenir Next, Segoe UI, sans-serif",
  },
  heroCard: {
    boxSizing: "border-box",
    maxWidth: "58rem",
    margin: "0 auto 1.25rem",
    border: "1px solid rgba(16, 33, 27, 0.15)",
    borderRadius: "1rem",
    padding: "1.25rem",
    backdropFilter: "blur(4px)",
    background: "rgba(255, 255, 255, 0.75)",
  },
  eyebrow,
  // The name of the game, on the home page.
  brand: eyebrow,
  title,
  subtitle: {
    margin: "0.65rem 0 0",
    color: "#2f4a3f",
  },
  error: {
    boxSizing: "border-box",
    maxWidth: "58rem",
    margin: "0 auto 1.25rem",
    padding: "0.75rem 1rem",
    borderRadius: "0.75rem",
    background: "#ffd9d1",
    border: "1px solid #f06b4f",
    color: "#7a1f0e",
  },
  grid: {
    maxWidth: "58rem",
    margin: "0 auto",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "1rem",
  },
  card: {
    border: "1px solid rgba(18, 28, 23, 0.16)",
    borderRadius: "1rem",
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.75rem",
    background: "rgba(255, 255, 255, 0.88)",
  },
  cardTitle: {
    margin: 0,
    fontFamily: "Space Grotesk, Manrope, sans-serif",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    fontSize: "0.95rem",
  },
  input: {
    borderRadius: "0.7rem",
    border: "1px solid #aec6bc",
    padding: "0.65rem 0.75rem",
    fontSize: "1rem",
    background: "#f9fdf8",
  },
  button: {
    border: "none",
    borderRadius: "0.8rem",
    padding: "0.7rem 1rem",
    fontWeight: 700,
    color: "white",
    background: "linear-gradient(120deg, #19744f 0%, #0f9f9f 100%)",
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: "1rem",
  },
  secondaryButton: {
    border: "1px solid #aec6bc",
    color: "#19744f",
    background: "#f9fdf8",
  },
  room: {
    maxWidth: "36rem",
    margin: "0 auto",
  },
  roomCode: {
    display: "block",
    fontSize: "clamp(2.6rem, 14vw, 4rem)",
    letterSpacing: "0.12em",
    lineHeight: 1.1,
    color: "#19744f",
  },
  share: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.75rem",
  },
  qrCode: {
    margin: "0 auto",
    borderRadius: "0.7rem",
  },
  shareDetails: {
    flex: "1 1 14rem",
    display: "grid",
    justifyItems: "start",
    gap: "0.6rem",
  },
  // One tap selects the whole link, for browsers where copying is not available.
  shareLink: {
    overflowWrap: "anywhere",
    userSelect: "all",
  },
  caption: {
    margin: 0,
    color: "#446457",
    fontSize: "0.9rem",
  },
  playerList: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "0.5rem",
  },
  playerRow: {
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
    padding: "0.6rem 0.75rem",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.35rem 0.6rem",
    background: "#fbfffd",
  },
  playerName: {
    overflowWrap: "anywhere",
  },
  tag: {
    color: "#446457",
    fontSize: "0.85rem",
    fontWeight: 700,
  },
  positiveTag: {
    color: "#1a6f4d",
  },
  warningTag: {
    color: "#a2400f",
  },
  settings: {
    display: "grid",
    gap: "0.75rem",
    margin: 0,
    padding: "0.75rem",
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
  },
  settingsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(6.5rem, 1fr))",
    gap: "0.75rem",
  },
  legend: {
    padding: "0 0.35rem",
    fontWeight: 700,
  },
  hooks: {
    display: "grid",
    gap: "0.5rem",
    margin: 0,
    padding: 0,
    border: "none",
  },
  // Looks like the labels of the other settings.
  hookLegend: {
    padding: 0,
    marginBottom: "0.35rem",
    fontSize: "0.95rem",
  },
  hookOption: {
    display: "flex",
    alignItems: "baseline",
    gap: "0.6rem",
    padding: "0.55rem 0.75rem",
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
    background: "#fbfffd",
    cursor: "pointer",
  },
  // The whole border, never its colour alone: React warns when a longhand replaces the shorthand.
  chosenHook: {
    border: "1px solid #19744f",
    boxShadow: "0 0 0 1px #19744f",
  },
  // Folded under the ready button of the players.
  // A grid on <details> itself would keep a gap under it once folded.
  hookCatalog: {
    padding: "0.75rem",
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
  },
  hookSummary: {
    fontWeight: 700,
    cursor: "pointer",
  },
  hookCatalogBody: {
    display: "grid",
    gap: "0.5rem",
    marginTop: "0.75rem",
  },
  hookThemeSummary: {
    fontWeight: 600,
    cursor: "pointer",
  },
  hookCatalogList: {
    display: "grid",
    gap: "0.3rem",
    margin: "0.4rem 0 0.25rem",
    paddingLeft: "1.2rem",
  },
  hookRadio: {
    flexShrink: 0,
    margin: 0,
    accentColor: "#19744f",
  },
  roundHeader: {
    position: "sticky",
    top: 0,
    zIndex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "0.75rem",
    margin: "-1rem -1rem 0",
    padding: "0.75rem 1rem",
    borderRadius: "1rem 1rem 0 0",
    borderBottom: "1px solid #d4e3dc",
    background: "rgba(255, 255, 255, 0.97)",
  },
  roundTitle: {
    margin: 0,
    fontSize: "1.15rem",
    fontFamily: "Space Grotesk, Manrope, sans-serif",
  },
  countdown: {
    fontSize: "1.6rem",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
  banner: {
    margin: 0,
    padding: "0.6rem 0.8rem",
    borderRadius: "0.7rem",
    background: "#fff1c9",
    border: "1px solid #e0b43a",
    fontWeight: 700,
  },
  bannerText: {
    margin: 0,
  },
  bannerHook: {
    margin: "0.3rem 0 0",
    fontWeight: 500,
  },
  sectionTitle: {
    margin: "0 0 0.5rem",
    fontSize: "1rem",
  },
  story: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "0.6rem",
  },
  storyPart: {
    paddingLeft: "0.75rem",
    borderLeft: "3px solid #9fd3bd",
  },
  storyText: {
    margin: 0,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  textarea: {
    borderRadius: "0.7rem",
    border: "1px solid #aec6bc",
    padding: "0.65rem 0.75rem",
    fontSize: "1rem",
    fontFamily: "inherit",
    background: "#f9fdf8",
    resize: "vertical",
  },
  texts: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "0.6rem",
  },
  textCard: {
    margin: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0.5rem",
    border: "1px solid #d4e3dc",
    borderRadius: "0.7rem",
    padding: "0.75rem",
    background: "#fbfffd",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  chosenCard: {
    borderColor: "#19744f",
    boxShadow: "0 0 0 1px #19744f",
  },
  winnerCard: {
    borderColor: "#19744f",
    background: "#e6f6ec",
    boxShadow: "0 0 0 1px #19744f",
  },
  hostControls: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))",
    gap: "0.6rem",
    paddingTop: "0.75rem",
    borderTop: "1px solid #d4e3dc",
  },
  playerStatus: {
    display: "flex",
    gap: "0.6rem",
    marginLeft: "auto",
  },
  storyTitle: title,
  finalStory: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gap: "1.5rem",
  },
  storySection: {
    display: "grid",
    gap: "0.5rem",
  },
  illustration: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    aspectRatio: "4 / 3",
    borderRadius: "0.75rem",
    overflow: "hidden",
    background: "#eef5f0",
  },
  illustrationPicture: {
    display: "contents",
  },
  illustrationImage: {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  linkButton: {
    display: "block",
    borderRadius: "0.8rem",
    padding: "0.7rem 1rem",
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "none",
    color: "white",
    background: "linear-gradient(120deg, #19744f 0%, #0f9f9f 100%)",
  },
  retry: {
    display: "grid",
    gap: "0.6rem",
    paddingTop: "0.75rem",
    borderTop: "1px solid #d4e3dc",
  },
} satisfies Record<string, CSSProperties>;

type Styles = Record<keyof typeof baseStyles, CSSProperties>;

export function applyTheme(theme: Theme): Styles {
  const overrides: Partial<Styles> = theme === "christmas" ? christmasStyles : {};
  const entries = Object.entries(baseStyles) as Array<[keyof Styles, CSSProperties]>;

  return Object.fromEntries(
    entries.map(([name, style]) => [name, { ...style, ...overrides[name] }]),
  ) as Styles;
}

export const styles = applyTheme(THEME);
