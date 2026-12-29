import leatherUrl from '../../features/student-passport/assets/cobalt-leather-cover.jpg';
import { emblemDots } from '../passport/emblemDots';

/**
 * The Passport cover's leather and foil emblem, lit by a lamp that moves: the grain of the hide throws
 * its own small shadows, the dots sit pressed into it, and each one catches the light at its own angle.
 */

export const LEATHER_URL = leatherUrl;

/** Where the emblem sits, in CSS pixels. The still version behind the canvas uses the same numbers. */
export const EMBLEM = { height: 48, right: 20 };

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;      // CSS pixels
uniform float ratio;    // device pixels per CSS pixel
uniform vec2 lamp;
uniform float glint;    // position of the passing gleam, CSS pixels
uniform sampler2D hide;
uniform sampler2D dots; // r: foil, g: the dot's own tilt, b: goal
out vec4 color;

uniform vec2 piece;     // one hide, CSS pixels
float grain(vec2 p) { return dot(texture(hide, p / piece).rgb, vec3(.3, .45, .25)); }
float pressed(vec2 p) { return textureLod(dots, p / size, 1.2).r; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  vec4 dot_ = texture(dots, p / size);
  float foil = smoothstep(.25, .75, dot_.r);

  // Slopes of the hide, and of the hollow each dot is pressed into
  float e = .7;
  vec2 rough = vec2(grain(p + vec2(e, 0.)) - grain(p - vec2(e, 0.)), grain(p + vec2(0., e)) - grain(p - vec2(0., e)));
  vec2 hollow = vec2(pressed(p + vec2(e, 0.)) - pressed(p - vec2(e, 0.)), pressed(p + vec2(0., e)) - pressed(p - vec2(0., e)));

  vec3 toLamp = normalize(vec3(lamp - p, 46.));
  vec3 halfway = normalize(toLamp + vec3(0., 0., 1.));
  float reach = exp(-dot(lamp - p, lamp - p) / 26000.);

  // Leather
  vec3 n = normalize(vec3(-rough * 3.2 + hollow * .85, 1.));
  vec3 photo = texture(hide, p / piece).rgb;
  float diffuse = max(dot(n, toLamp), 0.);
  vec3 leather = photo * (.5 + .62 * diffuse * (.45 + reach));
  leather += vec3(.62, .7, 1.) * pow(max(dot(n, halfway), 0.), 26.) * .2 * reach;
  leather *= 1. - .34 * smoothstep(0., .5, pressed(p)) * (1. - foil);

  // Foil: a mirror that is not quite flat. The hide shows through, and no two dots lie the same way.
  float turn = dot_.g / max(dot_.r, .01) * 6.2832;
  vec3 m = normalize(vec3(vec2(cos(turn), sin(turn)) * .2 - rough * 1.1 + hollow * .5, 1.));
  float shine = pow(max(dot(m, halfway), 0.), 34.) * (.35 + reach);
  float room = .5 + .5 * sin(m.x * 7. + m.y * 5. + p.x * .05 + lamp.x * .012);
  float gleam = exp(-pow((p.x - (size.y - p.y) * .35 - glint + m.x * 26.) / 13., 2.));
  vec3 silver = mix(vec3(.47, .53, .7), vec3(.9, .93, 1.), room * .75);
  vec3 lime = mix(vec3(.6, .68, .42), vec3(.93, .98, .74), room * .75);
  vec3 metal = mix(silver, lime, step(.5, dot_.b / max(dot_.r, .01)));
  metal = metal * (.78 + .3 * reach) + vec3(1., .99, .95) * (shine * .75 + gleam * .7);

  color = vec4(mix(leather, metal, foil * .97), 1.);
}`;

/** The dots as a picture the shader can read. */
function drawDots(w: number, h: number, ratio: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * ratio);
  c.height = Math.round(h * ratio);
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  const step = (EMBLEM.height / 22.5) * ratio;
  const left = c.width - EMBLEM.right * ratio - 28 * step;
  const top = (c.height - 21.5 * step) / 2 - 2.8 * step; // the drawn part is rows 3 to 24
  emblemDots().forEach((d, i) => {
    const tilt = Math.floor(((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1 * 255);
    g.fillStyle = `rgb(255 ${tilt} ${d.isGoal ? 255 : 0})`;
    g.beginPath();
    g.arc(left + d.x * step, top + d.y * step, d.r * step, 0, Math.PI * 2);
    g.fill();
  });
  return c;
}

export interface FoilScene {
  /** A point in the strip the lamp should lean towards, or null to let it wander. */
  aim: (at: { x: number; y: number } | null) => void;
  stop: () => void;
}

/** Adds a canvas to the host and draws until stopped. Null when the browser cannot; the still picture stays then. */
export function startFoil(host: HTMLElement, still: boolean, onReady: () => void, onLost: () => void): FoilScene | null {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  host.append(canvas);

  let gone = false;
  let frame = 0;
  let target: { x: number; y: number } | null = null;
  const picture = new Image();
  const clean = () => {
    gone = true;
    cancelAnimationFrame(frame);
    watcher?.disconnect();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };

  // The graphics card can drop a page's drawing at any time; go back to the still picture then
  canvas.addEventListener('webglcontextlost', () => { if (!gone) { clean(); onLost(); } });

  const program = gl.createProgram()!;
  let watcher: ResizeObserver | undefined;

  picture.onload = () => {
    if (gone) return;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[foil] not drawn', gl.getProgramInfoLog(program));
      return clean();
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'at');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

    const textures: WebGLTexture[] = [];
    const load = (unit: number, name: string, source: TexImageSource, wrap: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      textures[unit] ??= gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    };
    load(0, 'hide', picture, gl.MIRRORED_REPEAT);

    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const u = { size: uniform('size'), piece: uniform('piece'), ratio: uniform('ratio'), lamp: uniform('lamp'), glint: uniform('glint') };
    let w = 0;
    let h = 0;
    const lamp = { x: 0, y: 0 };

    const draw = (seconds: number) => {
      const wander = { x: w * (0.76 + 0.28 * Math.sin(seconds * 0.55)), y: h * (0.3 + 0.35 * Math.cos(seconds * 0.8)) };
      const goal = target ?? (still ? { x: w * 0.72, y: h * 0.1 } : wander);
      const ease = still ? 1 : 0.07;
      // Never over the words on the left: white on lit leather is hard to read
      lamp.x += (Math.max(goal.x, w * 0.5) - lamp.x) * ease;
      lamp.y += (goal.y - lamp.y) * ease;
      gl.uniform2f(u.lamp, lamp.x, lamp.y);
      // Every 5 s one gleam runs over the emblem, at the right end of the strip
      const pass = (seconds % 5) / 1.5;
      gl.uniform1f(u.glint, still || pass > 1 ? -1000 : w - 160 + pass * 220);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const fit = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 3);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.size, w, h);
      // One hide always spans the strip, so no seam shows
      const across = Math.max(w + 12, 444);
      gl.uniform2f(u.piece, across, across * (picture.height / picture.width));
      gl.uniform1f(u.ratio, ratio);
      load(1, 'dots', drawDots(w, h, ratio), gl.CLAMP_TO_EDGE);
      if (!lamp.x) { lamp.x = w * 0.6; lamp.y = h * 0.4; }
      draw(0);
    };
    watcher = new ResizeObserver(fit);
    watcher.observe(canvas);
    fit();
    onReady();
    if (still) return;

    // Thirty frames a second are plenty for a slow light. Browsers stop these calls in hidden tabs.
    const start = performance.now();
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 30) return;
      last = now;
      draw((now - start) / 1000 + 1);
    };
    frame = requestAnimationFrame(loop);
  };
  picture.src = leatherUrl;

  return { aim: (at) => { target = at; }, stop: clean };
}
