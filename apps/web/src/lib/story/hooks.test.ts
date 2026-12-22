import { describe, expect, it } from "vitest";
import { drawStoryHooks, getStoryHookLabel, isStoryHook, SHOWN_HOOKS, STORY_HOOKS } from "./hooks";
import { STORY_THEMES, type StoryTheme } from "./themes";

const themes = Object.keys(STORY_THEMES) as StoryTheme[];

describe("STORY_HOOKS", () => {
  it.each(themes)("offers 4 different hooks for the theme %s", (theme) => {
    const labels = Object.values(STORY_HOOKS[theme]);

    expect(labels).toHaveLength(4);
    expect(new Set(labels).size).toBe(4);
  });
});

describe("isStoryHook", () => {
  it("accepts every hook of its theme", () => {
    for (const theme of themes) {
      expect(Object.keys(STORY_HOOKS[theme]).every((hook) => isStoryHook(theme, hook))).toBe(true);
    }
  });

  it.each([
    ["christmas", "pigeon-mayor"],
    ["christmas", "Rudolphe est malade le soir de Noël"],
    ["christmas", "toString"],
    ["christmas", "__proto__"],
    ["christmas", ""],
    ["christmas", 1],
    ["christmas", null],
    ["christmas", ["stolen-sack"]],
    [null, "stolen-sack"],
  ] as const)("refuses, for the theme %j, the hook %j", (theme, hook) => {
    expect(isStoryHook(theme, hook)).toBe(false);
  });
});

describe("getStoryHookLabel", () => {
  it("gives the label of a hook of the theme, and nothing otherwise", () => {
    expect(getStoryHookLabel("christmas", "stolen-sack")).toBe(
      "La hotte du Père Noël a été volée\u00a0!",
    );
    expect(getStoryHookLabel("comedy", "stolen-sack")).toBeNull();
    expect(getStoryHookLabel(null, "stolen-sack")).toBeNull();
    expect(getStoryHookLabel("christmas", null)).toBeNull();
  });
});

describe("drawStoryHooks", () => {
  const all = Object.keys(STORY_HOOKS.christmas);

  it("offers different hooks of the theme", () => {
    const drawn = drawStoryHooks("christmas");

    expect(drawn).toHaveLength(SHOWN_HOOKS);
    expect(new Set(drawn).size).toBe(SHOWN_HOOKS);
    expect(all).toEqual(expect.arrayContaining(drawn));
  });

  it("depends on the random source", () => {
    expect(drawStoryHooks("christmas", {}, () => 0)).not.toEqual(
      drawStoryHooks("christmas", {}, () => 0.99),
    );
  });

  it("shows first the hooks that were not shown", () => {
    const shown = drawStoryHooks("christmas");
    const hidden = all.find((hook) => !shown.includes(hook));

    for (let draw = 0; draw < 20; draw += 1) {
      expect(drawStoryHooks("christmas", { shown })).toContain(hidden);
    }
  });

  it("keeps the chosen hook first", () => {
    const shown = drawStoryHooks("christmas");
    const kept = shown[2]!;

    for (let draw = 0; draw < 20; draw += 1) {
      const drawn = drawStoryHooks("christmas", { shown, kept });
      expect(drawn[0]).toBe(kept);
      expect(new Set(drawn).size).toBe(SHOWN_HOOKS);
    }
  });

  it("ignores a kept hook of another theme", () => {
    const drawn = drawStoryHooks("christmas", { kept: "pigeon-mayor" });

    expect(drawn).toHaveLength(SHOWN_HOOKS);
    expect(drawn).not.toContain("pigeon-mayor");
  });
});
