export const MAX_SVG_BYTES = 100_000;

// An optional namespace prefix (`<svg:script>`) must not hide a forbidden element.
const FORBIDDEN_ELEMENTS =
  /<\s*(?:[\w-]+:)?(?:script|foreignObject|iframe|embed|object|image|img|a|audio|video|link|meta|base|feImage|animate\w*|set|handler|listener)\b/i;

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

/**
 * The same texture on every illustration. `gouache-edge`, which the drawings may use, roughens the
 * edges; the grain covers the whole picture. Both stay cheap next to an animation: the grain never
 * changes, and the prompt keeps the edge filter away from what moves.
 */
const TEXTURE_DEFS =
  '<defs><filter id="gouache-edge" x="-5%" y="-5%" width="110%" height="110%">' +
  '<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="4"/>' +
  '<feDisplacementMap in="SourceGraphic" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter>' +
  '<filter id="gouache-grain" x="0" y="0" width="100%" height="100%">' +
  '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="9"/>' +
  '<feColorMatrix values="0 0 0 0 0.13  0 0 0 0 0.1  0 0 0 0 0.08  0 0 0 0.5 -0.2"/></filter></defs>';
const GRAIN = '<rect width="100%" height="100%" filter="url(#gouache-grain)"/>';
const STILL = "<style>*{animation:none!important}</style>";

/**
 * The drawing as shown: with the shared texture and, for people who ask for reduced motion, without
 * its animations. Browsers do not pass that preference on to an SVG shown in `<img>`.
 */
export function renderDrawing(svg: string, { still = false } = {}): string {
  return svg
    .replace(/^<svg\b[^>]*>/, (root) => root + TEXTURE_DEFS)
    .replace(/<\/svg>$/, `${GRAIN}${still ? STILL : ""}</svg>`);
}
