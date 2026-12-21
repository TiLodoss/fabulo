import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { christmasStyles } from "./christmas";
import { Decor } from "./christmas-decor";
import { applyTheme, baseStyles } from "./styles";

afterEach(cleanup);

// The theme changes the look of the elements, never how a screen arranges them.
const ARRANGEMENT =
  /^(display|position|top|zIndex|flex|grid|align|justify|order|(min|max)?(width|height)$)/i;

describe("theme", () => {
  it("leaves the usual styles untouched by default", () => {
    expect(applyTheme("default")).toEqual(baseStyles);
  });

  it("keeps the arrangement of the screens for Christmas", () => {
    const { page, ...others } = christmasStyles;
    const properties = Object.values(others).flatMap((style) => Object.keys(style));

    expect(properties.filter((name) => ARRANGEMENT.test(name))).toEqual([]);
    expect(applyTheme("christmas").page).toEqual({ ...baseStyles.page, ...page });
  });

  it("decorates the page for Christmas only, without any content to read", () => {
    const { container, rerender } = render(<Decor theme="christmas" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveTextContent("");

    rerender(<Decor theme="default" />);
    expect(container).toBeEmptyDOMElement();
  });
});
