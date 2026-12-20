import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { christmasStyles } from "./christmas";
import { Decor } from "./christmas-decor";
import { applyTheme, baseStyles } from "./styles";

afterEach(cleanup);

// Colours only: the layout is the same with and without the theme.
const COSMETIC = ["background", "border", "borderLeft", "borderColor", "boxShadow", "color"];

describe("theme", () => {
  it("leaves the usual styles untouched by default", () => {
    expect(applyTheme("default")).toEqual(baseStyles);
  });

  it("only changes colours for Christmas", () => {
    const { page, ...others } = christmasStyles;
    const properties = [page, ...Object.values(others)].flatMap((style) => Object.keys(style));

    expect(properties.filter((name) => !COSMETIC.includes(name))).toEqual([]);
    expect(applyTheme("christmas").page).toEqual({ ...baseStyles.page, ...page });
    expect(applyTheme("christmas").grid).toEqual(baseStyles.grid);
  });

  it("decorates the page for Christmas only, without any content to read", () => {
    const { container, rerender } = render(<Decor theme="christmas" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveTextContent("");

    rerender(<Decor theme="default" />);
    expect(container).toBeEmptyDOMElement();
  });
});
