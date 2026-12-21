const VERTEX_SHADER = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = position * .5 + .5;
    gl_Position = vec4(position, 0., 1.);
  }`;

/** Five tongues of flame, bent and torn by noise that moves upwards. */
const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 uv;
  uniform float time;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(
      mix(hash(i), hash(i + vec2(1, 0)), f.x),
      mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
      f.y);
  }
  float layeredNoise(vec2 p) {
    float value = 0., weight = .5;
    for (int i = 0; i < 5; i++) {
      value += weight * noise(p);
      p = p * 2.03 + 7.1;
      weight *= .5;
    }
    return value;
  }
  float tongue(float x, float at, float width, float height, float speed) {
    float sway = (noise(vec2(uv.y * 2.4 - time * speed, at * 9.)) - .5) * .3 * uv.y;
    float h = height * (.78 + .4 * noise(vec2(time * speed * .8, at * 31.)));
    float w = width * pow(max(1. - uv.y / h, 0.), .75) * (1. + uv.y * .4);
    return smoothstep(0., 1., 1. - abs(x - at + sway) / max(w, .001)) * step(uv.y, h);
  }
  void main() {
    float x = uv.x - .5 + (layeredNoise(vec2(uv.x * 5., uv.y * 3.5 - time * 1.5)) - .5) * .2 * (uv.y + .15);
    float heat = tongue(x, -.02, .2, .92, 1.1)
      + tongue(x, -.17, .15, .6, 1.4) * .9
      + tongue(x, .14, .16, .7, 1.25) * .9
      + tongue(x, .26, .1, .4, 1.7) * .8
      + tongue(x, -.28, .1, .36, 1.6) * .8;
    heat = heat * (.55 + layeredNoise(vec2(uv.x * 7., uv.y * 4. - time * 2.1)) * 1.05) - uv.y * .32;
    heat = clamp(heat * smoothstep(0., .1, uv.y), 0., 1.35);
    vec3 color = vec3(1.25, .34, .05) * smoothstep(.04, .5, heat)
      + vec3(.35, .5, .08) * smoothstep(.36, .85, heat)
      + vec3(.1, .22, .4) * smoothstep(.85, 1.35, heat);
    gl_FragColor = vec4(color, 1.);
  }`;

/** About 30 images per second: enough for a fire, and half the work for a phone. */
const FRAME_MS = 32;
const FIRST_IMAGE_SECONDS = 12;
/** The noise loses its precision on phones when the time grows too large. */
const LOOP_SECONDS = 600;

/** Returns how to draw the fire at a given time, or null without WebGL. */
function createPainter(canvas: HTMLCanvasElement): ((seconds: number) => void) | null {
  const gl = canvas.getContext("webgl", { alpha: false });
  const program = gl?.createProgram();

  if (!gl || !program) {
    return null;
  }

  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type);

    if (!shader) {
      return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }

  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }

  gl.useProgram(program);
  // A single triangle that covers the whole canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const time = gl.getUniformLocation(program, "time");

  return (seconds) => {
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/**
 * Lights the fire, and returns how to put it out. It stands still when the device asks for reduced
 * motion, and rests off screen. Without WebGL, the logs and embers of the picture remain.
 */
export function burn(canvas: HTMLCanvasElement): () => void {
  let paint = createPainter(canvas);

  if (!paint) {
    return () => {};
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let isVisible = true;
  let lastPaint = 0;
  let frame = 0;

  const observer = new IntersectionObserver((entries) => {
    isVisible = entries.at(-1)?.isIntersecting ?? true;
  });
  // Phones may take the graphics context back while the page is in the background.
  const handleLost = (event: Event) => {
    event.preventDefault();
    paint = null;
  };
  const handleRestored = () => {
    paint = createPainter(canvas);
    paint?.(FIRST_IMAGE_SECONDS);
  };
  const animate = (now: number) => {
    if (isVisible && !reducedMotion.matches && now - lastPaint > FRAME_MS) {
      lastPaint = now;
      paint?.(FIRST_IMAGE_SECONDS + ((now / 1000) % LOOP_SECONDS));
    }

    frame = requestAnimationFrame(animate);
  };

  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", handleLost);
  canvas.addEventListener("webglcontextrestored", handleRestored);
  paint(FIRST_IMAGE_SECONDS);
  frame = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", handleLost);
    canvas.removeEventListener("webglcontextrestored", handleRestored);
  };
}
