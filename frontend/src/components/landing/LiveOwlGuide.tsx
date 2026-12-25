import { useEffect, useRef, useState } from 'react';

interface LiveOwlGuideProps {
  hovered?: boolean;
  className?: string;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vCanvasUv;
void main() {
  vCanvasUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/**
 * Inverse-UV skeletal deformation shader for the photorealistic Sadhya owl cutout:
 * - Feet stay firmly locked to the ground baseline (no floating/sliding).
 * - Belly/chest expands rhythmically with organic breathing.
 * - Outstretched right wing rotates around its real shoulder hinge (idle + hover double-wave).
 * - Head tilts and turns with subtle 2.5D parallax tracking the user's cursor.
 * - Natural curved feathered eyelids blink smoothly behind the brass spectacle rims.
 */
const FRAG_SRC = `
precision highp float;
varying vec2 vCanvasUv;

uniform sampler2D uTex;
uniform float uBreath;
uniform float uWingAngle;
uniform float uHeadTilt;
uniform float uTailSway;
uniform float uBlink;
uniform float uHop;
uniform vec2 uLook;
uniform vec2 uAspect; // (w / h, 1.0)

vec2 rot2(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// Compute signed ellipse normalized radius (< 1 inside)
float ellipseDist(vec2 uv, vec2 center, vec2 radii) {
  vec2 d = (uv - center) / radii;
  return length(d);
}

void main() {
  // Generous canvas padding so wing wave & head tilt never clip at quad border
  // Source owl occupies center-left/bottom inside padded canvas
  vec2 uv = (vCanvasUv - vec2(0.11, 0.09)) / vec2(0.76, 0.85);

  // Subtle aspect-aware helper for physically circular rotations
  float ax = uAspect.x;

  // Ground anchor: 0 at feet (y >= 0.90), 1 above ankles (y <= 0.72)
  float feetLock = smoothstep(0.89, 0.70, uv.y);

  // Overall gentle body lean toward gaze + playful hover lift on torso only
  uv.x -= uLook.x * 0.011 * feetLock;
  uv.y += uHop * 0.016 * feetLock;

  // Outstretched right wing region mask (viewer's right, wing pointing to passport)
  float wingMask = smoothstep(0.54, 0.65, uv.x)
                 * smoothstep(0.28, 0.37, uv.y)
                 * smoothstep(0.78, 0.64, uv.y);

  // Rotate wing around real shoulder hinge (0.60, 0.54)
  if (wingMask > 0.001) {
    vec2 wPivot = vec2(0.60, 0.54);
    vec2 rel = vec2((uv.x - wPivot.x) * ax, uv.y - wPivot.y);
    vec2 rRel = rot2(rel, -uWingAngle * wingMask);
    uv.x = wPivot.x + rRel.x / ax;
    uv.y = wPivot.y + rRel.y;
  }

  // Head + ear-tufts pivot mask (excludes outstretched wing)
  float headMask = smoothstep(0.49, 0.33, uv.y) * (1.0 - wingMask * 0.92);
  if (headMask > 0.001) {
    vec2 hPivot = vec2(0.43, 0.39);
    vec2 rel = vec2((uv.x - hPivot.x) * ax, uv.y - hPivot.y);
    vec2 rRel = rot2(rel, -uHeadTilt * headMask);
    uv.x = hPivot.x + rRel.x / ax;
    uv.y = hPivot.y + rRel.y;

    // 2.5D head parallax shift (stronger at center face/beak, zero at crown edge)
    float faceSphere = smoothstep(0.36, 0.06, length(vec2((uv.x - 0.45) * ax, uv.y - 0.25)));
    uv -= uLook * vec2(0.016, 0.012) * faceSphere;
    // Slight feather tip counter-sway on ear tufts
    float tuftMask = smoothstep(0.18, 0.03, uv.y);
    uv.x -= sin(uHeadTilt * 6.0) * 0.004 * tuftMask;
  }

  // Organic breathing swell centered on chest/belly (0.42, 0.60)
  vec2 bCenter = vec2(0.42, 0.60);
  vec2 bDiff = uv - bCenter;
  float bZone = exp(-dot(bDiff / vec2(0.28, 0.24), bDiff / vec2(0.28, 0.24)));
  bZone *= feetLock * (1.0 - wingMask * 0.7);
  uv -= bDiff * vec2(0.030, 0.020) * uBreath * bZone;

  // Tail / folded left-wing micro counterbalance sway
  float tailMask = smoothstep(0.34, 0.06, uv.x) * smoothstep(0.42, 0.66, uv.y) * feetLock;
  uv.x -= uTailSway * 0.010 * tailMask;

  // Outside source texture bounds -> clean transparent
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec4 tex = texture2D(uTex, uv);
  if (tex.a < 0.004) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 rgb = tex.rgb;

  // Preserve antique-brass spectacle rims in front of eyelids
  float dRimL = abs(ellipseDist(uv, vec2(0.416, 0.286), vec2(0.056, 0.051)) - 1.0);
  float dRimR = abs(ellipseDist(uv, vec2(0.595, 0.278), vec2(0.053, 0.048)) - 1.0);
  float onBrassRim = smoothstep(0.11, 0.04, min(dRimL, dRimR));

  // Subtle natural upper+lower eyelid blink behind glasses
  if (uBlink > 0.002 && onBrassRim < 0.9) {
    float eyeL = ellipseDist(uv, vec2(0.365, 0.236), vec2(0.056, 0.044));
    float eyeR = ellipseDist(uv, vec2(0.574, 0.234), vec2(0.036, 0.041));

    // Process each eye socket cleanly
    for (int i = 0; i < 2; i++) {
      vec2 ec = i == 0 ? vec2(0.365, 0.236) : vec2(0.574, 0.234);
      vec2 er = i == 0 ? vec2(0.056, 0.044) : vec2(0.036, 0.041);
      float ed = i == 0 ? eyeL : eyeR;
      if (ed < 1.03) {
        // Vertical position inside eye (-1 top, +1 bottom)
        float ny = (uv.y - ec.y) / er.y;
        float nx = (uv.x - ec.x) / er.x;
        // Curved arch contour for cute owl blink
        float arch = -0.14 * (nx * nx);
        float upperEdge = mix(-1.08, 0.72, uBlink) + arch;
        float lowerEdge = mix(1.08, 0.56, uBlink) + arch * 0.5;

        float maskInEye = smoothstep(1.02, 0.88, ed);
        float upperLid = smoothstep(upperEdge + 0.14, upperEdge - 0.12, ny);
        float lowerLid = smoothstep(lowerEdge - 0.14, lowerEdge + 0.12, ny);
        float lid = clamp(max(upperLid, lowerLid) * maskInEye * (1.0 - onBrassRim), 0.0, 1.0);

        if (lid > 0.01) {
          // Soft feathered chestnut-cream lid shading matching owl's brow plumage
          float lidShade = clamp((ny + 1.0) * 0.5, 0.0, 1.0);
          vec3 lidCol = mix(vec3(0.76, 0.64, 0.51), vec3(0.55, 0.42, 0.30), lidShade);
          // Delicate darker lash line right along the closing edge
          float lashDist = abs(ny - upperEdge);
          float lash = smoothstep(0.22, 0.02, lashDist) * smoothstep(0.05, 0.25, uBlink);
          lidCol = mix(lidCol, vec3(0.18, 0.12, 0.08), lash * 0.85);
          // Subtle ambient crease shadow on the visible iris right below the descending lid
          float castShad = smoothstep(0.32, 0.0, ny - upperEdge) * smoothstep(upperEdge, upperEdge + 0.28, ny) * uBlink;
          rgb *= (1.0 - castShad * 0.28);
          rgb = mix(rgb, lidCol, lid);
        }
      }
    }
  }

  // Tiny living catchlight glint inside each pupil shifting subtly toward cursor
  if (uBlink < 0.72) {
    float vis = 1.0 - smoothstep(0.32, 0.70, uBlink);
    vec2 gOff = uLook * vec2(0.0045, 0.003);
    float glintL = smoothstep(0.0065, 0.001, length(vec2((uv.x - (0.376 + gOff.x)) * ax, uv.y - (0.214 + gOff.y))));
    float glintR = smoothstep(0.0055, 0.001, length(vec2((uv.x - (0.578 + gOff.x)) * ax, uv.y - (0.214 + gOff.y))));
    rgb += vec3(0.95, 0.96, 1.0) * (glintL + glintR) * 0.26 * vis * (1.0 - onBrassRim);
  }

  gl_FragColor = vec4(rgb * tex.a, tex.a);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * Photorealistic 3D-rendered owl character brought to life at 60fps via a tiny single-draw WebGL
 * skeletal-warp & eyelid-blink shader, with an automatic transparent <img> fallback.
 */
export default function LiveOwlGuide({ hovered = false, className = '' }: LiveOwlGuideProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoveredRef = useRef(hovered);
  const pointerTargetRef = useRef({ x: 0.45, y: -0.05 }); // naturally glances toward the passport!
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setFallback(true);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) {
      setFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setFallback(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTex = gl.getUniformLocation(prog, 'uTex');
    const uBreath = gl.getUniformLocation(prog, 'uBreath');
    const uWingAngle = gl.getUniformLocation(prog, 'uWingAngle');
    const uHeadTilt = gl.getUniformLocation(prog, 'uHeadTilt');
    const uTailSway = gl.getUniformLocation(prog, 'uTailSway');
    const uBlink = gl.getUniformLocation(prog, 'uBlink');
    const uHop = gl.getUniformLocation(prog, 'uHop');
    const uLook = gl.getUniformLocation(prog, 'uLook');
    const uAspect = gl.getUniformLocation(prog, 'uAspect');

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let disposed = false;
    let ready = false;
    let rafId = 0;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.uniform1i(uTex, 0);
      gl.uniform2f(uAspect, img.naturalWidth / img.naturalHeight, 1.0);
      ready = true;
    };
    img.onerror = () => {
      if (!disposed) setFallback(true);
    };
    img.src = '/images/sadhya-owl-guide.webp';

    // Track pointer smoothly across the viewport relative to the owl
    const onPointerMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width * 0.45;
      const cy = r.top + r.height * 0.30;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 280));
      pointerTargetRef.current = { x: nx, y: ny };
    };
    const onPointerLeave = () => {
      pointerTargetRef.current = { x: 0.45, y: -0.05 };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let lookX = 0.42;
    let lookY = -0.04;
    let hopVal = 0;
    let waveBoost = 0;
    let nextBlinkAt = performance.now() + 2600;
    let blinkStart = -1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.max(1, Math.round(rect.width * dpr));
      const th = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      gl.viewport(0, 0, tw, th);
    };

    const start = performance.now();
    const render = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);
      if (!ready) return;

      resize();
      const t = (now - start) * 0.001;

      // Damped spring toward cursor gaze (plus gentle curious drift toward passport)
      const tx = pointerTargetRef.current.x + Math.sin(t * 0.72) * 0.14;
      const ty = pointerTargetRef.current.y + Math.sin(t * 1.15) * 0.08;
      lookX += (tx - lookX) * 0.075;
      lookY += (ty - lookY) * 0.075;

      // Hover excitement (enthusiastic wing wave + little eager lean)
      const targetBoost = hoveredRef.current ? 1 : 0;
      waveBoost += (targetBoost - waveBoost) * 0.09;
      const targetHop = hoveredRef.current ? Math.abs(Math.sin(t * 6.0)) * 0.65 : 0;
      hopVal += (targetHop - hopVal) * 0.14;

      // Natural breathing cycle (~3.6s per breath)
      const breath = Math.sin(t * 1.72) * 0.5 + 0.5;

      // Friendly inviting right-wing wave: periodic gentle idle wave + lively hover double-wave
      const idleCycle = Math.pow(Math.max(0, Math.sin(t * 0.9)), 2.2);
      const idleWave = Math.sin(t * 4.4) * 0.105 * idleCycle + Math.sin(t * 1.8) * 0.04;
      const hoverWave = Math.sin(t * 8.2) * 0.175 + 0.06;
      const wingAngle = idleWave * (1 - waveBoost) + hoverWave * waveBoost;

      // Head curiosity tilt + subtle tail feather sway
      const headTilt = lookX * 0.068 + Math.sin(t * 0.85) * 0.028 + waveBoost * 0.032;
      const tailSway = Math.sin(t * 1.65 + 1.1) * 0.65 + wingAngle * 1.6;

      // Realistic quick blink every 3.4 - 5.6 seconds (occasional double blink!)
      let blink = 0;
      if (now >= nextBlinkAt && blinkStart < 0) {
        blinkStart = now;
      }
      if (blinkStart >= 0) {
        const dt = (now - blinkStart) / 195; // crisp 195ms owl blink
        if (dt <= 1.0) {
          blink = Math.sin(dt * Math.PI);
        } else {
          blinkStart = -1;
          nextBlinkAt = now + (Math.random() < 0.22 ? 260 : 3200 + Math.random() * 2600);
        }
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uBreath, breath);
      gl.uniform1f(uWingAngle, wingAngle);
      gl.uniform1f(uHeadTilt, headTilt);
      gl.uniform1f(uTailSway, tailSway);
      gl.uniform1f(uBlink, blink);
      gl.uniform1f(uHop, hopVal);
      gl.uniform2f(uLook, lookX, lookY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  if (fallback) {
    return (
      <div ref={wrapRef} className={`relative select-none ${className}`}>
        <img
          src="/images/sadhya-owl-guide.webp"
          alt="Realistic 3D scholarly owl wearing brass spectacles gesturing toward the 2026 Student Passport"
          width={582}
          height={640}
          loading="lazy"
          decoding="async"
          className="h-auto w-full select-none drop-shadow-[0_14px_20px_rgba(12,24,18,0.28)]"
        />
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      role="img"
      aria-label="Live animated 3D scholarly owl wearing brass spectacles gesturing toward the 2026 Student Passport"
      className={`relative aspect-[51/50] select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full drop-shadow-[0_12px_18px_rgba(10,18,14,0.24)]"
      />
    </div>
  );
}
