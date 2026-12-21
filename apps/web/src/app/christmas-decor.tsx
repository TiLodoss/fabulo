import { useEffect, useRef } from "react";
import { burn } from "./christmas-fire";
import type { Theme } from "./theme";

export function Decor({ theme }: { theme: Theme }) {
  return theme === "christmas" ? (
    <div className="christmas-decor" aria-hidden="true" data-testid="christmas-decor">
      <div className="light" />
      <div className="shade" />
      <div className="skirting" />
      <div className="floor" />
      <div className="flicker" />
      <div className="garland" />
      <div className="tree">
        <div className="tree-lights" />
      </div>
      <div className="hearth">
        <Fire />
      </div>
    </div>
  ) : null;
}

function Fire() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => (canvas.current ? burn(canvas.current) : undefined), []);

  return <canvas ref={canvas} className="fire" width={230} height={216} />;
}
