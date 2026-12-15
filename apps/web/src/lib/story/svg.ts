export const MAX_SVG_BYTES = 100_000;

// An optional namespace prefix (`<svg:script>`) must not hide a forbidden element.
const FORBIDDEN_ELEMENTS =
  /<\s*(?:[\w-]+:)?(?:script|foreignObject|iframe|embed|object|image|img|a|audio|video|link|meta|base|feImage|animate|set|handler|listener)\b/i;

const FORBIDDEN_PATTERNS = [
  FORBIDDEN_ELEMENTS,
  // Doctype and entities (entity expansion), processing instructions (style sheets).
  /<!/,
  /<\?/,
  // Event handlers, wherever they are.
  /\bon[a-z]+\s*=/i,
  /javascript:/i,
  /data:/i,
  /@import/i,
  // References are only allowed to the document itself.
  /url\s*\(\s*(?!['"]?#)/i,
  /href\s*=\s*(?!['"]#)/i,
];

const ROOT =
  /^<svg\b[^>]*\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["'][^>]*>[\s\S]*<\/svg>$/;

/**
 * True for a self-contained SVG document, safe to serve as an image: an `<svg>` root, under the
 * size limit, without scripts, event handlers or external references. Shown through `<img>` with
 * a restrictive Content-Security-Policy, so this is a second line of defence.
 */
export function isSafeSvg(svg: string): boolean {
  return (
    Buffer.byteLength(svg) <= MAX_SVG_BYTES &&
    ROOT.test(svg) &&
    !FORBIDDEN_PATTERNS.some((pattern) => pattern.test(svg))
  );
}

/** The SVG document in a model answer, which may wrap it in a code block or a sentence. */
export function extractSvg(text: string): string | null {
  const start = text.indexOf("<svg");
  const end = text.lastIndexOf("</svg>");

  if (start === -1 || end < start) {
    return null;
  }

  // Comments are harmless but rejected by the validation: drop them.
  const svg = text.slice(start, end + "</svg>".length).replace(/<!--[\s\S]*?-->/g, "");
  return isSafeSvg(svg) ? svg : null;
}
