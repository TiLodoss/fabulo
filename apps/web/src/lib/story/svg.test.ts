import { describe, expect, it } from "vitest";
import { offlineIllustration } from "./offline";
import { extractSvg, isSafeSvg, MAX_SVG_BYTES, renderDrawing } from "./svg";

const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">';
const wrap = (body: string) => `${open}${body}</svg>`;

describe("isSafeSvg", () => {
  it("accepts a self-contained drawing with internal references and styles", () => {
    expect(
      isSafeSvg(
        wrap(
          '<style>.a { fill: url(#g); }</style><defs><linearGradient id="g"/></defs>' +
            '<rect class="a" width="10" height="10" style="fill: url(\'#g\')"/>' +
            '<use href="#g"/><use xlink:href="#g"/><path d="M0 0 L10 10" stroke-opacity="0.5"/>',
        ),
      ),
    ).toBe(true);
    expect(isSafeSvg(offlineIllustration("Once upon a time"))).toBe(true);
    expect(
      isSafeSvg(
        wrap(
          "<style>.m { animation: drift 8s infinite alternate }" +
            '@keyframes drift { to { transform: translateX(9px) } }</style><g class="m"/>',
        ),
      ),
    ).toBe(true);
  });

  it.each([
    ["no svg root", "<html><body></body></html>"],
    ["no namespace", '<svg viewBox="0 0 1 1"></svg>'],
    ["content after the root", `${wrap("")}<script>alert(1)</script>`],
    ["content before the root", `<p>hi</p>${wrap("")}`],
    ["a script", wrap("<script>alert(1)</script>")],
    [
      "a prefixed script",
      wrap('<x:script xmlns:x="http://www.w3.org/2000/svg">alert(1)</x:script>'),
    ],
    ["a script with spaces", wrap("< script>alert(1)</script>")],
    ["a foreignObject", wrap("<foreignObject><div>hi</div></foreignObject>")],
    ["an event handler", wrap('<rect onload="alert(1)"/>')],
    ["an event handler in upper case", wrap('<rect ONCLICK = "alert(1)"/>')],
    ["an event handler on the root", '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>'],
    ["a javascript link", wrap('<a href="javascript:alert(1)"><rect/></a>')],
    ["an external use", wrap('<use href="https://evil.example/x.svg#a"/>')],
    ["an external xlink", wrap('<use xlink:href="//evil.example/x.svg#a"/>')],
    ["an entity-encoded href", wrap('<use href="&#x23;a"/>')],
    ["an external image", wrap('<image href="https://evil.example/a.png"/>')],
    [
      "an external url in a style",
      wrap("<style>rect { fill: url(https://evil.example/a) }</style>"),
    ],
    ["an external url in an attribute", wrap('<rect fill="url( http://evil.example/a)"/>')],
    ["a css import", wrap('<style>@import "https://evil.example/a.css";</style>')],
    ["a data uri", wrap('<rect style="background: url(data:image/png;base64,AAAA)"/>')],
    ["a doctype with entities", `<!DOCTYPE svg [<!ENTITY a "aaaa">]>${wrap("&a;")}`],
    ["an inner doctype", wrap('<!ENTITY a "x">')],
    ["a processing instruction", wrap('<?xml-stylesheet href="https://evil.example/a.css"?>')],
    ["an iframe", wrap('<iframe src="https://evil.example"></iframe>')],
    ["an animation of a link", wrap('<set attributeName="href" to="https://evil.example"/>')],
    ["a SMIL transform", wrap('<animateTransform attributeName="transform" to="9"/>')],
    ["too large", wrap(`<desc>${"a".repeat(MAX_SVG_BYTES)}</desc>`)],
  ])("rejects %s", (_name, svg) => {
    expect(isSafeSvg(svg)).toBe(false);
  });
});

describe("extractSvg", () => {
  it("takes the drawing out of a code block and drops comments", () => {
    const answer = `Here it is:\n\`\`\`svg\n${wrap("<!-- sun --><circle r='5'/>")}\n\`\`\``;

    expect(extractSvg(answer)).toBe(wrap("<circle r='5'/>"));
  });

  it("returns null without a drawing, or with an unsafe one", () => {
    expect(extractSvg("Sorry, I cannot draw.")).toBeNull();
    expect(extractSvg(wrap("<script>alert(1)</script>"))).toBeNull();
  });
});

describe("renderDrawing", () => {
  const drawing = wrap('<g filter="url(#gouache-edge)"><rect/></g>');

  it("gives every drawing the same texture, and stays safe", () => {
    const shown = renderDrawing(drawing);

    expect(shown.startsWith(`${open}<defs><filter id="gouache-edge"`)).toBe(true);
    expect(shown.endsWith('filter="url(#gouache-grain)"/></svg>')).toBe(true);
    expect(shown).not.toContain("animation:none");
    expect(isSafeSvg(shown)).toBe(true);
  });

  it("stops the animations on request", () => {
    const shown = renderDrawing(drawing, { still: true });

    expect(shown).toContain("<style>*{animation:none!important}</style></svg>");
    expect(isSafeSvg(shown)).toBe(true);
  });
});
