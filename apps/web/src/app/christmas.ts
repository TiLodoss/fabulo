import type { CSSProperties } from "react";

const RED = "#b3182b";
const GREEN = "#14532d";
const CREAM = "#fffaf3";
const GOLD = "#c8963e";
const BUTTON = `linear-gradient(120deg, ${RED} 0%, #c9283a 100%)`;

/** Applied over the usual styles of the same name: colours only, never the layout. */
export const christmasStyles = {
  page: {
    color: "#2a1a16",
    background:
      "radial-gradient(circle at 50% 0%, rgba(255, 214, 140, 0.18), transparent 50%), linear-gradient(180deg, #14503a 0%, #0d3b2a 55%, #082619 100%)",
  },
  heroCard: { border: `1px solid ${GOLD}`, background: CREAM },
  eyebrow: { color: RED },
  subtitle: { color: "#4a352c" },
  card: { border: `1px solid ${GOLD}`, background: CREAM },
  input: { border: "1px solid #cdb79a", background: "#ffffff" },
  textarea: { border: "1px solid #cdb79a", background: "#ffffff" },
  button: { background: BUTTON },
  linkButton: { background: BUTTON },
  secondaryButton: { border: "1px solid #cdb79a", color: GREEN, background: CREAM },
  roomCode: { color: RED },
  caption: { color: "#5f4a3f" },
  tag: { color: "#5f4a3f" },
  positiveTag: { color: GREEN },
  playerRow: { border: "1px solid #ead9c0", background: "#ffffff" },
  roundHeader: { background: CREAM },
  settings: { border: "1px solid #ead9c0" },
  storyPart: { borderLeft: `3px solid ${GOLD}` },
  textCard: { border: "1px solid #ead9c0", background: "#ffffff" },
  chosenCard: { borderColor: RED, boxShadow: `0 0 0 1px ${RED}` },
  winnerCard: { borderColor: GREEN, background: "#eaf5ec", boxShadow: `0 0 0 1px ${GREEN}` },
  illustration: { background: "#f5ebdc" },
} satisfies Record<string, CSSProperties>;
