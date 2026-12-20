import { describe, expect, it } from "vitest";
import { isStoryTheme, STORY_THEMES } from "./themes";

describe("isStoryTheme", () => {
  it("accepts every theme of the list", () => {
    expect(Object.keys(STORY_THEMES).every(isStoryTheme)).toBe(true);
  });

  it.each(["", "Noël", "toString", "__proto__", 1, null, undefined, {}, ["christmas"]])(
    "refuses %j",
    (value) => {
      expect(isStoryTheme(value)).toBe(false);
    },
  );
});
