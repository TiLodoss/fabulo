import type { CSSProperties } from "react";
import "./christmas.css";

// The fonts are declared in christmas.css.
const SCRIPT = '"Great Vibes", cursive';
const SERIF = '"EB Garamond", Garamond, Georgia, serif';

const INK = "#2b1a14";
const PAPER = "#fbf5e8";
const FIELD = "#fffdf8";
const SHADED_PAPER = "#f1e5cd";
const WINE = "#641520";
const BUTTON = "#6d1722";
const GOLD = "#b58a45";
const PALE_GOLD = "#dfcba4";
const CREAM = "#f6e8cf";
const MUTED = "#6a5443";
const GREEN = "#2d5a3d";
const LINE = "1px solid #e0cfae";
const STRONG_LINE = "1px solid #a18a66";
const RADIUS = "3px";

const scriptTitle: CSSProperties = {
  fontFamily: SCRIPT,
  fontWeight: 400,
  lineHeight: 1.1,
  color: WINE,
  // The words of this font are too close to each other.
  wordSpacing: "0.14em",
  textWrap: "balance",
};

const field: CSSProperties = {
  border: STRONG_LINE,
  borderRadius: RADIUS,
  padding: "0.55rem 0.7rem",
  background: FIELD,
  color: INK,
  fontFamily: SERIF,
  fontSize: "1.125rem",
};

const button: CSSProperties = {
  borderRadius: RADIUS,
  background: BUTTON,
  color: "#fdf3df",
  fontWeight: 600,
  fontSize: "1.125rem",
};

/** Applied over the usual styles of the same name: the look only, never the arrangement of a screen. */
export const christmasStyles = {
  page: {
    // The decorations are placed from the page on narrow screens.
    position: "relative",
    // Set by christmas.css on the pages that have decorations.
    padding: "var(--scene-top, 2rem) 1.25rem var(--scene-bottom, 4rem)",
    color: INK,
    background: "#3a0f16",
    fontFamily: SERIF,
    fontSize: "1.125rem",
    fontVariantNumeric: "lining-nums",
    lineHeight: 1.45,
  },
  heroCard: {
    margin: "0 auto 1.75rem",
    border: "none",
    padding: 0,
    backdropFilter: "none",
    background: "none",
    color: CREAM,
  },
  eyebrow: { color: "#eccb8b", fontSize: "0.9rem" },
  brand: {
    letterSpacing: "normal",
    textTransform: "none",
    fontFamily: SCRIPT,
    fontSize: "clamp(5rem, 17vw, 7.5rem)",
    lineHeight: 0.95,
    color: "#eccb8b",
    textShadow: "0 2px 18px rgba(20, 2, 4, 0.6)",
  },
  title: {
    margin: "0.75rem 0 0",
    fontFamily: SERIF,
    fontSize: "1.45rem",
    fontWeight: 600,
    lineHeight: 1.2,
  },
  subtitle: { margin: "0.25rem 0 0", color: CREAM },
  error: { borderRadius: RADIUS },
  grid: { gap: "1.75rem" },
  // An invitation card: ivory paper, with two thin golden lines inside the edge.
  card: {
    border: "none",
    borderRadius: "4px",
    padding: "clamp(1.35rem, 6vw, 1.75rem)",
    gap: "0.9rem",
    background: PAPER,
    boxShadow: [
      `inset 0 0 0 8px ${PAPER}`,
      `inset 0 0 0 9px ${GOLD}`,
      `inset 0 0 0 12px ${PAPER}`,
      `inset 0 0 0 13px ${PALE_GOLD}`,
      "0 2px 4px rgba(15, 2, 3, 0.4)",
      "0 18px 44px rgba(15, 2, 3, 0.55)",
    ].join(", "),
  },
  cardTitle: { ...scriptTitle, fontSize: "clamp(2.1rem, 10vw, 2.6rem)" },
  label: { gap: "0.3rem", fontSize: "1.125rem", fontWeight: 500 },
  input: field,
  textarea: field,
  button,
  linkButton: button,
  secondaryButton: { border: STRONG_LINE, color: "#54321f", background: "transparent" },
  roomCode: {
    marginTop: "0.4rem",
    fontFamily: SERIF,
    fontSize: "clamp(2.7rem, 13vw, 4rem)",
    fontWeight: 600,
    color: INK,
  },
  qrCode: { borderRadius: RADIUS },
  caption: { color: MUTED, fontSize: "1.02rem" },
  playerList: { gap: 0, borderTop: LINE },
  playerRow: {
    border: "none",
    borderBottom: LINE,
    borderRadius: 0,
    padding: "0.55rem 0.1rem",
    background: "none",
  },
  tag: { color: MUTED, fontSize: "1rem", fontWeight: 600 },
  positiveTag: { color: GREEN },
  settings: { border: LINE, borderRadius: RADIUS, padding: "0.75rem 1rem 1rem" },
  legend: { fontWeight: 600 },
  hookLegend: { fontSize: "1.125rem", fontWeight: 500 },
  hookOption: { border: LINE, borderRadius: RADIUS, background: FIELD, fontSize: "1.05rem" },
  chosenHook: { border: `1px solid ${GREEN}`, boxShadow: `0 0 0 1px ${GREEN}` },
  hookRadio: { accentColor: GREEN },
  hookCatalog: { border: LINE, borderRadius: RADIUS, padding: "0.75rem 1rem" },
  hookSummary: { fontWeight: 600 },
  hookThemeSummary: { color: WINE, fontSize: "1.15rem" },
  hookCatalogList: { fontSize: "1.05rem" },
  // Kept inside the golden lines of the card.
  roundHeader: {
    margin: "-0.6rem 0 0",
    padding: "0.6rem 0 0.7rem",
    borderRadius: 0,
    borderBottom: LINE,
    background: PAPER,
  },
  roundTitle: { ...scriptTitle, fontSize: "clamp(1.7rem, 7vw, 2.2rem)" },
  countdown: { fontSize: "1.8rem", fontWeight: 600 },
  banner: { border: "none", borderRadius: RADIUS, background: SHADED_PAPER, fontWeight: 600 },
  sectionTitle: { margin: "0 0 0.4rem", color: WINE, fontSize: "1.25rem", fontWeight: 600 },
  storyPart: { paddingLeft: 0, borderLeft: "none" },
  textCard: { border: LINE, borderRadius: RADIUS, padding: "0.9rem 1rem", background: FIELD },
  chosenCard: { borderColor: GREEN, boxShadow: `0 0 0 1px ${GREEN}` },
  winnerCard: { borderColor: GREEN, background: "#eef3e6", boxShadow: `0 0 0 1px ${GREEN}` },
  hostControls: { borderTop: LINE },
  retry: { borderTop: LINE },
  storyTitle: { ...scriptTitle, margin: 0, fontSize: "clamp(2.4rem, 11vw, 2.9rem)" },
  finalStory: { gap: "1.75rem" },
  storySection: { fontSize: "1.2rem", lineHeight: 1.6 },
  illustration: { borderRadius: RADIUS, background: SHADED_PAPER },
} satisfies Record<string, CSSProperties>;
