import { describe, expect, it } from "vitest";
import { renderStoryHtml } from "./export-html";
import { renderDrawing } from "./svg";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect/></svg>';

describe("renderStoryHtml", () => {
  it("escapes every text and inlines the illustrations as images", () => {
    const html = renderStoryHtml({
      title: "<script>alert('title')</script>",
      sections: [
        {
          text: 'Hello <img src=x onerror="alert(1)"> & bye',
          author: "</p><b>Eve</b>",
          imagePrompt: '" onload="alert(2)',
          svg: SVG,
        },
        { text: "No picture yet", author: "Nova", imagePrompt: "A cat", svg: null },
      ],
    });

    expect(html).not.toMatch(/<script|<b>|<img src=x/);
    expect(html).toContain("<title>&lt;script&gt;alert(&#39;title&#39;)&lt;/script&gt;</title>");
    expect(html).toContain("Hello &lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; bye");
    expect(html).toContain("&lt;/p&gt;&lt;b&gt;Eve&lt;/b&gt;");
    expect(html).toContain('alt="&quot; onload=&quot;alert(2)"');
    const dataUri = (svg: string) =>
      `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    expect(html).toContain(`<img src="${dataUri(renderDrawing(SVG))}"`);
    expect(html).toContain(
      `<source srcset="${dataUri(renderDrawing(SVG, { still: true }))}" media="(prefers-reduced-motion: reduce)">`,
    );
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(html).toContain("No picture yet");
    expect(html).toContain('<html lang="fr">');
  });
});
