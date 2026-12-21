import "@testing-library/jest-dom";

// jsdom cannot draw, and reports each attempt as an error: the app then does without the drawing.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = () => null;
}
