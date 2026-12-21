import { renderDrawing } from "./svg";

export type ExportedStory = {
  title: string;
  sections: Array<{ text: string; author: string; imagePrompt: string; svg: string | null }>;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/**
 * One self-contained HTML file that works offline: illustrations are inlined as data URIs in
 * `<img>`, where an SVG cannot run anything, and the page itself allows no script.
 */
export function renderStoryHtml(story: ExportedStory): string {
  const sections = story.sections
    .map(({ text, author, imagePrompt, svg }) => {
      const image = svg
        ? `<picture><source srcset="${dataUri(renderDrawing(svg, { still: true }))}" media="(prefers-reduced-motion: reduce)"><img src="${dataUri(renderDrawing(svg))}" alt="${escapeHtml(imagePrompt)}" width="400" height="300"></picture>`
        : "";
      return `<section>${image}<p>${escapeHtml(text)}</p><p class="author">${escapeHtml(author)}</p></section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${escapeHtml(story.title)}</title>
<style>
body { max-width: 40rem; margin: 0 auto; padding: 2rem 1.25rem; font-family: Georgia, serif; line-height: 1.6; color: #10211b; background: #fbfaf5; }
h1 { font-size: 2rem; line-height: 1.2; }
section { margin: 2rem 0; }
img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; border-radius: 0.75rem; }
p { white-space: pre-wrap; overflow-wrap: anywhere; }
.author { color: #446457; font-size: 0.9rem; font-family: sans-serif; }
footer { color: #446457; font-size: 0.8rem; font-family: sans-serif; }
</style>
</head>
<body>
<h1>${escapeHtml(story.title)}</h1>
${sections}
<footer>Écrit à plusieurs avec Fabulo.</footer>
</body>
</html>
`;
}
