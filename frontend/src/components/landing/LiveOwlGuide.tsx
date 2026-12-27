import { useEffect, useRef, useState } from 'react';
import { lookPointFor, noticeableAt } from '../../lib/companionGuide';
import { CHANNELS, GESTURES, REST, headFor, owlReply, zoneAt, type OwlGesture, type OwlPose } from '../../lib/owlMotion';

interface LiveOwlGuideProps {
  className?: string;
  /** A short line for the speech bubble; null puts the usual one back. */
  onSay?: (text: string | null) => void;
}

/** Each part: its place in the owl picture (x0, y0, x1, y1), then in the layer sheet (x, y). Drawn in this order. */
const PARTS = [
  [24, 469, 148, 581, 730, 330], // tail
  [318, 233, 575, 448, 380, 320], // open wing
  [60, 178, 388, 633, 0, 0], // body and legs
  [5, 259, 169, 566, 730, 0], // folded wing
  [61, 7, 393, 301, 380, 0], // head
  [200, 145, 392, 224, 700, 480], // spectacles
];
const SHEET = [904, 559];

/** The box in picture pixels, and how far the canvas reaches past it so hops and wing beats are never cut. */
const BOX = { x: -84, y: -68, w: 766, h: 751 };
const REACH = { left: 0.34, right: 0.1, top: 0.2, bottom: 0.04 };

const VERT = `
attribute vec2 aGrid;
uniform vec4 uRect; uniform vec2 uSheetAt; uniform vec2 uSheet; uniform vec4 uView; uniform int uPart;
uniform vec3 uHead; uniform vec2 uHeadOff; uniform vec3 uWings; uniform float uTail;
uniform vec4 uBody; uniform vec2 uRoot; uniform float uBreath;
varying vec2 vUv; varying vec2 vP;
vec2 turn(vec2 p, vec2 c, float a) { // + is anticlockwise on screen
  float s = sin(radians(a)), k = cos(radians(a)); p -= c;
  return c + vec2(p.x * k + p.y * s, p.y * k - p.x * s);
}
void main() {
  vec2 p = mix(uRect.xy, uRect.zw, aGrid);
  vP = p;
  vUv = (uSheetAt + p - uRect.xy) / uSheet;
  float lean = uBody.x, crouch = uBody.y, puff = uBody.z;
  if (uPart == 0) p = turn(p, vec2(114., 505.), -uTail);
  if (uPart == 1) {
    p = turn(p, vec2(446., 332.), uWings.y * smoothstep(400., 520., p.x));
    p = turn(p, vec2(374., 322.), uWings.x);
  }
  if (uPart == 3) p = turn(p, vec2(112., 292.), -uWings.z * (.75 + .25 * smoothstep(300., 520., p.y)));
  if (uPart >= 4) {
    // The face stands out from the head like a dome, so turning slides it across
    vec2 q = (p - vec2(232., 165.)) / vec2(168., 152.);
    float z = 78. * max(0., 1. - dot(q, q));
    vec2 b = (p - vec2(302., 206.)) / vec2(26., 34.);
    z += 16. * exp(-dot(b, b));
    if (uPart == 5) z += 9.;
    p += z * sin(radians(uHead.xy));
    p = turn(p, vec2(226., 262.), -uHead.z);
    p += uHeadOff + vec2(uHead.x * .28, 0.);
    p = mix(p, vec2(226., 262.) + (p - vec2(226., 262.)) * (1. + .025 * puff), 1.);
  }
  float held = uPart == 2 ? smoothstep(598., 548., p.y) : 1.; // feet stay planted
  float chest = exp(-pow((p.y - 420.) / 120., 2.));
  if (uPart < 4) {
    p.x += (p.x - 222.) * chest * held * (.013 * uBreath + .075 * puff);
    p.y -= held * smoothstep(560., 300., p.y) * 2.6 * uBreath;
  } else p.y -= 2.6 * uBreath;
  p.y += crouch * held;
  p = mix(p, turn(p, vec2(230., 575.), -lean), held);
  p += vec2(uRoot.x, -uRoot.y);
  gl_Position = vec4((p.x - uView.x) / uView.z * 2. - 1., 1. - (p.y - uView.y) / uView.w * 2., 0., 1.);
}`;

const FRAG = `
precision highp float;
uniform sampler2D uTex; uniform int uIsHead; uniform vec3 uEyes; uniform vec4 uRect; uniform vec2 uSheetAt; uniform vec2 uSheet;
varying vec2 vUv; varying vec2 vP;
vec4 pic(vec2 p) { return texture2D(uTex, (uSheetAt + p - uRect.xy) / uSheet); }
vec3 eye(vec3 col, vec2 c, vec2 r, vec2 pupil, vec2 patchAt) {
  vec2 n = (vP - c) / r; float d = length(n);
  if (d > 1.12) return col;
  // Wider or narrower pupil: slide the iris in or out around it, the rim stays
  vec2 o = vP - pupil; float l = length(o) / 32.;
  if (l < 1.) col = mix(col, pic(pupil + o * (1. - uEyes.z * 1.6 * (1. - l) * smoothstep(0., .3, l + .12))).rgb, smoothstep(1.02, .9, d));
  float arch = .2 * (1. - n.x * n.x);
  float upper = mix(-1.35, .34, uEyes.x) + arch;
  float lower = max(upper, min(mix(1.3, .36, uEyes.x) + arch, mix(1.3, -.12, uEyes.y) - arch * 1.6 + .3 * uEyes.y));
  float soft = .07;
  float lid = max(smoothstep(upper + soft, upper - soft, n.y), smoothstep(lower - soft, lower + soft, n.y));
  lid *= smoothstep(1.1, .97, d);
  if (lid <= 0.) return col * (1. - .35 * uEyes.x * smoothstep(.5, 0., n.y - upper));
  vec3 skin = pic(patchAt + (vP - c) * .8).rgb;
  skin *= .62 + .42 * sqrt(max(0., 1. - d * d * .8)); // round over the eyeball
  float seam = min(abs(n.y - upper), abs(n.y - lower));
  skin = mix(vec3(.13, .08, .06), skin, smoothstep(.02, .17, seam));
  return mix(col, skin, lid);
}
void main() {
  vec4 t = texture2D(uTex, vUv);
  if (uIsHead == 1 && t.a > .5) {
    t.rgb = eye(t.rgb, vec2(213.5, 155.5), vec2(36., 32.), vec2(218., 157.), vec2(182., 214.));
    t.rgb = eye(t.rgb, vec2(333., 150.), vec2(19., 30.), vec2(327., 149.), vec2(352., 212.));
  }
  gl_FragColor = t;
}`;

/** How quickly each part answers, in 1/s: heads snap round, a body has weight. */
const SPEED: Partial<Record<keyof OwlPose, number>> = {
  yaw: 15, pitch: 15, roll: 17, lift: 60, shiftX: 40, crouch: 30, lean: 12, puff: 14, lidU: 45, lidL: 24, wrist: 26, wingR: 24, wingL: 24, pupil: 9,
};

const GRID = 26;

function buildProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const prog = gl.createProgram();
  if (!prog) return null;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
    gl.deleteShader(s); // goes away with the program
  }
  gl.linkProgram(prog);
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) return prog;
  console.warn('Owl shader failed', gl.getProgramInfoLog(prog));
  gl.deleteProgram(prog);
  return null;
}

/**
 * The landing page owl. One picture cut into jointed parts, each moved from its own joint, so it
 * keeps its photographic plumage. It notices what the visitor points at and answers when touched.
 */
export default function LiveOwlGuide({ className = '', onSay }: LiveOwlGuideProps) {
  const wrapRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shadowRef = useRef<HTMLSpanElement>(null);
  const tapRef = useRef<((x: number, y: number) => void) | null>(null);
  const sayRef = useRef(onSay);
  sayRef.current = onSay;
  const [still, setStill] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (still) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const gl = canvas?.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    const prog = gl && buildProgram(gl);
    if (!canvas || !wrap || !gl || !prog) {
      setStill(true);
      return;
    }

    gl.useProgram(prog);
    const verts: number[] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++)
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) verts.push((x + i) / GRID, (y + j) / GRID);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(prog, 'aGrid'));
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'aGrid'), 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(
      ['uRect', 'uSheetAt', 'uSheet', 'uView', 'uPart', 'uHead', 'uHeadOff', 'uWings', 'uTail', 'uBody', 'uRoot', 'uBreath', 'uIsHead', 'uEyes']
        .map((n) => [n, gl.getUniformLocation(prog, n)]),
    );
    gl.uniform2f(u.uSheet, SHEET[0], SHEET[1]);
    gl.uniform4f(
      u.uView, BOX.x - REACH.left * BOX.w, BOX.y - REACH.top * BOX.h,
      BOX.w * (1 + REACH.left + REACH.right), BOX.h * (1 + REACH.top + REACH.bottom),
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const texture = gl.createTexture();
    let ready = false;
    let disposed = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true;
      wake();
    };
    img.onerror = () => !disposed && setStill(true);
    img.src = '/images/sadhya-owl-layers.webp';

    // ── What it is doing ────────────────────────────────────────────────
    const pose: OwlPose = { ...REST };
    const speed: OwlPose = { ...REST };
    let gesture: OwlGesture | null = null;
    let queued: OwlGesture | null = null;
    let gestureT = 0;
    let clock = 0;
    let arrived = false;
    let look: { x: number; y: number } | null = null;
    let glance = { yaw: 3, pitch: 0 };
    let nextIdle = 5;
    let nextBlink = 2;
    let blinkT = -1;
    let quietSince = 0;
    let taps: number[] = [];
    let sayTimer = 0;
    let showing = false; // the visitor is on the passport

    const play = (next: OwlGesture) => {
      if (gesture && GESTURES[gesture].locked) queued = next;
      else {
        gesture = next;
        gestureT = 0;
      }
    };
    const say = (text: string | null, ms = 2600) => {
      window.clearTimeout(sayTimer);
      sayRef.current?.(text);
      if (text) sayTimer = window.setTimeout(() => sayRef.current?.(null), ms);
    };
    const stir = () => {
      quietSince = clock;
      if (gesture !== 'doze') return false;
      play('ruffle');
      return true;
    };

    const step = (dt: number) => {
      clock += dt;
      gestureT += dt;
      if (gesture && gestureT >= GESTURES[gesture].length && !GESTURES[gesture].hold) {
        if (gesture === 'arrive') queued ??= 'wave';
        gesture = queued ?? (showing ? 'present' : null);
        queued = null;
        gestureT = 0;
        nextIdle = Math.max(nextIdle, clock + 2.5);
      }
      if (!gesture && clock > nextIdle) {
        nextIdle = clock + 3 + Math.random() * 3.5;
        const r = Math.random();
        if (clock - quietSince > 45) play('doze');
        else if (look) glance = { yaw: 0, pitch: 0 };
        else if (r < 0.5) glance = { yaw: -20 + Math.random() * 32, pitch: -5 + Math.random() * 10 };
        else if (r < 0.66) play('tilt');
        else if (r < 0.78) play('ruffle');
        else if (r < 0.89) play('stretch');
        else play('wave');
      }

      const spec = gesture ? GESTURES[gesture] : null;
      const target: OwlPose = { ...REST, ...spec?.at(gestureT) };
      if (!spec?.ownsHead) {
        let face = glance;
        if (look) {
          const r = wrap.getBoundingClientRect();
          face = headFor(look.x - (r.left + r.width * 0.41), look.y - (r.top + r.height * 0.31));
        }
        target.yaw += face.yaw;
        target.pitch += face.pitch;
        target.roll += face.yaw * 0.12;
        target.lean += face.yaw * 0.07;
      }
      target.tail += Math.sin(clock * 1.3) * 1.6;
      target.wingR += Math.sin(clock * 1.7) * 1.4;
      target.wrist += Math.sin(clock * 1.7 - 0.9) * 2;

      if (clock > nextBlink && blinkT < 0) blinkT = 0;
      let blink = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        blink = blinkT < 0.07 ? blinkT / 0.07 : Math.max(0, 1 - (blinkT - 0.1) / 0.13);
        if (blinkT > 0.24) {
          blinkT = -1;
          nextBlink = clock + (Math.random() < 0.2 ? 0.14 : 2.4 + Math.random() * 3.2);
        }
      }

      // Critically damped springs: any change of mind stays smooth
      for (const k of CHANNELS) {
        const w = SPEED[k] ?? 16;
        const gap = pose[k] - target[k];
        const push = (speed[k] + w * gap) * dt;
        const fade = Math.exp(-w * dt);
        speed[k] = (speed[k] - w * push) * fade;
        pose[k] = target[k] + (gap + push) * fade;
      }
      return Math.max(pose.lidU, blink);
    };

    const draw = (lid: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3f(u.uHead, pose.yaw, pose.pitch, pose.roll);
      gl.uniform2f(u.uHeadOff, pose.headX, pose.headY);
      gl.uniform3f(u.uWings, pose.wingR, pose.wrist, pose.wingL);
      gl.uniform1f(u.uTail, pose.tail);
      gl.uniform4f(u.uBody, pose.lean, pose.crouch, pose.puff, 0);
      gl.uniform2f(u.uRoot, pose.shiftX, pose.lift);
      gl.uniform1f(u.uBreath, Math.sin(clock * (gesture === 'doze' ? 1.2 : 1.9)));
      gl.uniform3f(u.uEyes, lid, pose.lidL, pose.pupil);
      PARTS.forEach((p, i) => {
        gl.uniform1i(u.uPart, i);
        gl.uniform1i(u.uIsHead, i === 4 ? 1 : 0);
        gl.uniform4f(u.uRect, p[0], p[1], p[2], p[3]);
        gl.uniform2f(u.uSheetAt, p[4], p[5]);
        gl.drawArrays(gl.TRIANGLES, 0, GRID * GRID * 6);
      });
      const shown = arrived ? Math.min(1, Math.max(0, (pose.shiftX + 225) / 110)) : 0;
      canvas.style.opacity = String(shown);
      if (shadowRef.current) {
        const air = Math.min(1, pose.lift / 90);
        shadowRef.current.style.transform = `translateX(${((pose.shiftX / BOX.w) * wrap.clientWidth).toFixed(1)}px) scale(${1 - air * 0.4})`;
        shadowRef.current.style.opacity = String(shown * (1 - air * 0.55));
      }
    };

    // ── Runs only while on screen ───────────────────────────────────────
    let raf = 0;
    let last = 0;
    let onScreen = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      draw(step(dt));
    };
    const wake = () => {
      const run = ready && onScreen && !document.hidden;
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (!arrived && entry.intersectionRatio >= 0.5) {
          arrived = true;
          pose.shiftX = GESTURES.arrive.at(0).shiftX ?? 0;
          play('arrive');
        }
        wake();
      },
      { threshold: [0, 0.5] },
    );
    seen.observe(wrap);
    document.addEventListener('visibilitychange', wake);

    // ── Notices controls and cards, never the pointer over blank space ──
    let noticed: Element | null = null;
    let noticeTimer = 0;
    let pointer: { x: number; y: number } | null = null;
    const notice = (el: Element | null, at: { x: number; y: number }, moved = false) => {
      if (el === noticed && !moved) return;
      noticed = el;
      window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => {
        const isPassport = !!el?.closest('[data-owl-show]');
        look = el ? lookPointFor(el.getBoundingClientRect(), at) : null;
        if (!el) glance = { yaw: 3, pitch: 0 };
        if (isPassport && !showing) play('present');
        if (!isPassport && gesture === 'present') gesture = null;
        if (!isPassport && queued === 'present') queued = null;
        showing = isPassport;
      }, el ? 120 : 260);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer = { x: e.clientX, y: e.clientY };
      if (onScreen) {
        stir();
        notice(noticeableAt(e.target as Element), pointer);
      }
    };
    const focus = (e: FocusEvent) => {
      const el = noticeableAt(e.target as Element);
      if (!el?.matches(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      notice(el, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    const gone = () => {
      pointer = null;
      notice(null, { x: 0, y: 0 });
    };
    let scrollTimer = 0;
    const scrolled = () => {
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        if (pointer && onScreen) notice(noticeableAt(document.elementFromPoint(pointer.x, pointer.y)), pointer, true);
      }, 140);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', focus);
    document.addEventListener('scroll', scrolled, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', gone);

    tapRef.current = (x, y) => {
      if (!arrived) return;
      const now = performance.now();
      taps = [...taps.filter((t) => now - t < 5000), now];
      if (stir()) {
        say('Hoo? I was only resting my eyes');
        return;
      }
      if (gesture && GESTURES[gesture].locked) return;
      // From the keyboard there is no place to touch: say hello
      const reply = x < 0 ? { gesture: 'wave' as const, text: 'Hello there!' } : owlReply(zoneAt(x, y), taps, now);
      play(reply.gesture);
      say(reply.text);
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      seen.disconnect();
      window.clearTimeout(noticeTimer);
      window.clearTimeout(scrollTimer);
      window.clearTimeout(sayTimer);
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('scroll', scrolled, { capture: true });
      document.documentElement.removeEventListener('pointerleave', gone);
      tapRef.current = null;
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(prog);
    };
  }, [still]);

  if (still) {
    return (
      <div className={`relative select-none ${className}`}>
        <img
          src="/images/sadhya-owl-guide.webp"
          alt="Owl in brass spectacles pointing a wing at the 2026 Student Passport"
          width={582}
          height={640}
          loading="lazy"
          decoding="async"
          className="h-auto w-full select-none"
        />
      </div>
    );
  }

  return (
    <button
      ref={wrapRef}
      type="button"
      data-companion
      aria-label="Say hello to the Sadhya owl"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (e.detail === 0) tapRef.current?.(-1, -1);
        else tapRef.current?.(BOX.x + ((e.clientX - r.left) / r.width) * BOX.w, BOX.y + ((e.clientY - r.top) / r.height) * BOX.h);
      }}
      className={`relative block aspect-[51/50] cursor-pointer touch-manipulation select-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] ${className}`}
    >
      <span
        ref={shadowRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[4.5%] left-[17%] h-[10%] w-[48%] bg-[radial-gradient(closest-side,rgba(15,23,42,0.42),rgba(15,23,42,0.16)_55%,transparent)] opacity-0 dark:bg-[radial-gradient(closest-side,rgba(0,0,0,0.85),rgba(0,0,0,0.4)_55%,transparent)]"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute max-w-none opacity-0"
        style={{
          left: `${-REACH.left * 100}%`,
          top: `${-REACH.top * 100}%`,
          width: `${(1 + REACH.left + REACH.right) * 100}%`,
          height: `${(1 + REACH.top + REACH.bottom) * 100}%`,
        }}
      />
    </button>
  );
}
