import "./christmas.css";
import type { Theme } from "./theme";

const BULB_COLORS = ["#ffd166", "#ef5350", "#7ddc8f", "#7cc4ff"];

// Spread by index rather than at random, so that the server and the browser render the same page.
const SNOWFLAKES = Array.from({ length: 24 }, (_, index) => {
  const size = 4 + (index % 4) * 2;
  const duration = 11 + ((index * 5) % 9);

  return {
    left: `${(index * 37 + 3) % 100}%`,
    width: size,
    height: size,
    animationDuration: `${duration}s`,
    // Negative: the snow is already falling when the page opens.
    animationDelay: `${-((index * 7) % duration)}s`,
  };
});

const BULBS = Array.from({ length: 14 }, (_, index) => ({
  left: `${index * 7.4 + 1.5}%`,
  background: BULB_COLORS[index % BULB_COLORS.length],
  animationDelay: `${-(index % 3) * 0.8}s`,
}));

export function Decor({ theme }: { theme: Theme }) {
  return theme === "christmas" ? (
    <div className="christmas-decor" aria-hidden="true" data-testid="christmas-decor">
      {BULBS.map((style) => (
        <span key={style.left} className="bulb" style={style} />
      ))}
      {SNOWFLAKES.map((style, index) => (
        <span key={index} className="snowflake" style={style} />
      ))}
    </div>
  ) : null;
}
