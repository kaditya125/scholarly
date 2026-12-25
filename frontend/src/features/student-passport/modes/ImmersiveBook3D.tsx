import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import {
  createCuttingMatTexture,
  createDieCutStickerTabTexture,
  createFoliageShadowTexture,
  createPageEdgeTexture,
  createPebbledLeatherMaps,
  createPostcardTabTexture,
  createRedBadgeTabTexture,
  createSoftShadowTexture,
} from '../materials/proceduralTextures';
import {
  renderBackCoverCanvas,
  renderCh01LeftCanvas,
  renderCh01RightCanvas,
  renderCh02GatefoldHeatmapCanvas,
  renderCh02LeftCanvas,
  renderCh02RightCoralCanvas,
  renderFrontCoverCanvas,
} from '../materials/pageCanvasRenderer';
import { loadPermittedProfileImage } from '../materials/photoHalftone';
import { GatePageId, StudentPassportSnapshot } from '../types/studentPassport.types';

export interface ImmersiveBook3DProps {
  snapshot: StudentPassportSnapshot;
  page: GatePageId;
  wallOpen: boolean;
  onToggleWall: () => void;
  onWebGLContextLost: () => void;
}

const BOOK_W = 2.66;
const BOOK_H = 3.43; // exact 1024/1320 ratio
const STACK_DEPTH = 0.20;
const COVER_THICK = 0.048;

function makePageTexture(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Creates a passport-shaped rounded rectangle slab with planar [0..1] UVs on its outer face. */
function createRoundedSlabGeo(w: number, h: number, radius: number, depth: number, rightRoundedOnly = true) {
  const s = new THREE.Shape();
  const lr = rightRoundedOnly ? 0.035 : radius;
  const rr = radius;
  const hw = w / 2;
  const hh = h / 2;

  s.moveTo(-hw + lr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + lr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - lr);
  s.lineTo(-hw, -hh + lr);
  s.quadraticCurveTo(-hw, -hh, -hw + lr, -hh);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.center();

  // Normalize front/back planar UVs cleanly into [0..1] so foil typography maps edge-to-edge
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uv.setXY(i, (px + hw) / w, (py + hh) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Dynamic S-curve paper curl anchored at spine edge (x = 0). Zero z-fighting via explicit zOffset. */
function applyPageCurl(geo: THREE.PlaneGeometry, bendAmount: number, zOffset = 0) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const t = Math.max(0, Math.min(1, x / BOOK_W));
    // Natural paper flex: firm near spine, arched through middle, gentle trailing curl at tip
    const arch = Math.sin(t * Math.PI * 0.94) * bendAmount + Math.sin(t * Math.PI * 2) * (bendAmount * 0.12);
    pos.setZ(i, arch + zOffset);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

const BookScene: React.FC<ImmersiveBook3DProps> = ({
  snapshot,
  page,
  wallOpen,
  onToggleWall,
}) => {
  const { gl, camera } = useThree();
  const maxAniso = gl.capabilities.getMaxAnisotropy();
  const [fontsTick, setFontsTick] = useState(0);
  const [profileImg, setProfileImg] = useState<HTMLImageElement | null>(null);

  // Explicitly wait for locally bundled self-hosted OFL fonts so 3D canvas textures render crisp typography
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts) {
      Promise.allSettled([
        document.fonts.load('400 48px "Anton"'),
        document.fonts.load('400 32px "Instrument Serif"'),
        document.fonts.load('italic 400 32px "Instrument Serif"'),
        document.fonts.load('600 20px "IBM Plex Mono"'),
        document.fonts.load('700 20px "Inter"'),
        document.fonts.ready,
      ]).then(() => {
        if (active) setFontsTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Load student's actual profile photo safely (CORS anonymous only; silent fallback on blocked/private URLs)
  useEffect(() => {
    let active = true;
    if (!snapshot.identity.photoURL) {
      setProfileImg(null);
      return;
    }
    loadPermittedProfileImage(snapshot.identity.photoURL).then((img) => {
      if (active) setProfileImg(img);
    });
    return () => {
      active = false;
    };
  }, [snapshot.identity.photoURL]);

  const textures = useMemo(() => {
    const leather = createPebbledLeatherMaps(THREE, 512);
    const matTex = createCuttingMatTexture(THREE);
    const foliageTex = createFoliageShadowTexture(THREE);
    const edgeTex = createPageEdgeTexture(THREE);
    const shadowTex = createSoftShadowTexture(THREE);
    const postcardTex = createPostcardTabTexture(THREE);
    const stickerTex = createDieCutStickerTabTexture(THREE);
    const redBadgeTex = createRedBadgeTabTexture(THREE);

    const coverFront = makePageTexture(renderFrontCoverCanvas(snapshot), maxAniso);
    const coverBack = makePageTexture(renderBackCoverCanvas(snapshot), maxAniso);
    const ch01Left = makePageTexture(renderCh01LeftCanvas(snapshot, profileImg), maxAniso);
    const ch01Right = makePageTexture(renderCh01RightCanvas(snapshot), maxAniso);
    const ch02Left = makePageTexture(renderCh02LeftCanvas(snapshot), maxAniso);
    const ch02RightClosed = makePageTexture(renderCh02RightCoralCanvas(snapshot, false), maxAniso);
    const ch02RightOpen = makePageTexture(renderCh02RightCoralCanvas(snapshot, true), maxAniso);
    const ch02Wall = makePageTexture(renderCh02GatefoldHeatmapCanvas(snapshot), maxAniso);

    return {
      leather,
      matTex,
      foliageTex,
      edgeTex,
      shadowTex,
      postcardTex,
      stickerTex,
      redBadgeTex,
      coverFront,
      coverBack,
      ch01Left,
      ch01Right,
      ch02Left,
      ch02RightClosed,
      ch02RightOpen,
      ch02Wall,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, maxAniso, fontsTick, profileImg]);

  useEffect(() => {
    return () => {
      textures.leather.bumpMap.dispose();
      textures.leather.roughnessMap.dispose();
      textures.matTex.dispose();
      textures.foliageTex.dispose();
      textures.edgeTex.dispose();
      textures.shadowTex.dispose();
      textures.postcardTex.dispose();
      textures.stickerTex.dispose();
      textures.redBadgeTex.dispose();
      textures.coverFront.dispose();
      textures.coverBack.dispose();
      textures.ch01Left.dispose();
      textures.ch01Right.dispose();
      textures.ch02Left.dispose();
      textures.ch02RightClosed.dispose();
      textures.ch02RightOpen.dispose();
      textures.ch02Wall.dispose();
    };
  }, [textures]);

  // Rounded physical leather board geometries (real rounded passport outer corners!)
  const frontCoverGeo = useMemo(
    () => createRoundedSlabGeo(BOOK_W + 0.05, BOOK_H + 0.08, 0.16, COVER_THICK, true),
    [],
  );
  const backCoverGeo = useMemo(
    () => createRoundedSlabGeo(BOOK_W + 0.05, BOOK_H + 0.08, 0.16, COVER_THICK, true),
    [],
  );

  // Curved turning sheet geometries (hinged cleanly at x = 0)
  const turningFrontGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(BOOK_W, BOOK_H, 36, 14);
    g.translate(BOOK_W / 2, 0, 0);
    return g;
  }, []);
  const turningBackGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(BOOK_W, BOOK_H, 36, 14);
    g.translate(BOOK_W / 2, 0, 0);
    g.rotateY(Math.PI);
    g.translate(BOOK_W, 0, 0);
    return g;
  }, []);

  useEffect(() => {
    return () => {
      frontCoverGeo.dispose();
      backCoverGeo.dispose();
      turningFrontGeo.dispose();
      turningBackGeo.dispose();
    };
  }, [frontCoverGeo, backCoverGeo, turningFrontGeo, turningBackGeo]);

  // Pivot & mesh refs
  const bookGroupRef = useRef<THREE.Group>(null);
  const coverPivotRef = useRef<THREE.Group>(null);
  const turnPivotRef = useRef<THREE.Group>(null);
  const gatefoldPivotRef = useRef<THREE.Group>(null);
  const foliageMeshRef = useRef<THREE.Mesh>(null);
  const shadowPlaneRef = useRef<THREE.Mesh>(null);
  const turnShadeRef = useRef<THREE.MeshBasicMaterial>(null);

  const prevPageRef = useRef<GatePageId>(page);
  const [settledLeftTex, setSettledLeftTex] = useState<'ch01' | 'ch02'>('ch01');
  const [settledRightTex, setSettledRightTex] = useState<'ch01' | 'ch02'>('ch01');
  const [isFlipping, setIsFlipping] = useState(false);
  const [gatefoldVisible, setGatefoldVisible] = useState(false);
  const animRef = useRef({ flip: 0 });

  // Animate contact shadow footprint smoothly between 1-panel closed, 2-panel open, & 3-panel gatefold
  const animateShadowFootprint = (centerX: number, width: number, dur: number) => {
    if (!shadowPlaneRef.current) return;
    gsap.to(shadowPlaneRef.current.position, { x: centerX + 0.08, duration: dur, ease: 'power3.inOut' });
    gsap.to(shadowPlaneRef.current.scale, { x: width / (BOOK_W + 0.92), duration: dur, ease: 'power3.inOut' });
  };

  useEffect(() => {
    const prev = prevPageRef.current;
    prevPageRef.current = page;

    if (!bookGroupRef.current || !coverPivotRef.current || !turnPivotRef.current) return;

    const killAll = () => {
      gsap.killTweensOf(animRef.current);
      gsap.killTweensOf(bookGroupRef.current!.position);
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(coverPivotRef.current!.rotation);
    };

    if (page === 'cover') {
      killAll();
      setIsFlipping(false);
      setGatefoldVisible(false);
      gsap.to(coverPivotRef.current.rotation, { y: 0, duration: 0.78, ease: 'power3.inOut' });
      gsap.to(bookGroupRef.current.position, { x: -BOOK_W / 2, duration: 0.78, ease: 'power3.inOut' });
      gsap.to(camera.position, { z: 7.55, x: 0, y: -0.04, duration: 0.78, ease: 'power3.inOut' });
      animateShadowFootprint(BOOK_W / 2, BOOK_W + 0.92, 0.78);
      return;
    }

    if (prev === 'cover') {
      killAll();
      setSettledLeftTex(page === 'ch02' ? 'ch02' : 'ch01');
      setSettledRightTex(page === 'ch02' ? 'ch02' : 'ch01');
      setIsFlipping(false);
      gsap.to(coverPivotRef.current.rotation, { y: -Math.PI, duration: 0.85, ease: 'power3.inOut' });
      gsap.to(bookGroupRef.current.position, { x: 0, duration: 0.85, ease: 'power3.inOut' });
      gsap.to(camera.position, { z: 7.85, x: 0, y: -0.04, duration: 0.85, ease: 'power3.inOut' });
      animateShadowFootprint(0, BOOK_W * 2 + 1.05, 0.85);
      return;
    }

    if (prev === 'ch01' && page === 'ch02') {
      killAll();
      setSettledLeftTex('ch01');
      setSettledRightTex('ch02');
      setIsFlipping(true);
      animRef.current.flip = 0;

      gsap.to(animRef.current, {
        flip: 1,
        duration: 0.88,
        ease: 'power2.inOut',
        onUpdate: () => {
          const p = animRef.current.flip;
          if (turnPivotRef.current) turnPivotRef.current.rotation.y = -p * Math.PI;
          const bend = Math.sin(p * Math.PI) * 0.46;
          applyPageCurl(turningFrontGeo, bend, 0.005);
          applyPageCurl(turningBackGeo, bend, -0.005);
          if (turnShadeRef.current) turnShadeRef.current.opacity = Math.sin(p * Math.PI) * 0.22;
        },
        onComplete: () => {
          setSettledLeftTex('ch02');
          setIsFlipping(false);
          if (turnShadeRef.current) turnShadeRef.current.opacity = 0;
        },
      });
      return;
    }

    if (prev === 'ch02' && page === 'ch01') {
      killAll();
      setGatefoldVisible(false);
      setSettledLeftTex('ch01');
      setSettledRightTex('ch02');
      setIsFlipping(true);
      animRef.current.flip = 1;

      gsap.to(animRef.current, {
        flip: 0,
        duration: 0.88,
        ease: 'power2.inOut',
        onUpdate: () => {
          const p = animRef.current.flip;
          if (turnPivotRef.current) turnPivotRef.current.rotation.y = -p * Math.PI;
          const bend = Math.sin(p * Math.PI) * 0.46;
          applyPageCurl(turningFrontGeo, bend, 0.005);
          applyPageCurl(turningBackGeo, bend, -0.005);
          if (turnShadeRef.current) turnShadeRef.current.opacity = Math.sin(p * Math.PI) * 0.22;
        },
        onComplete: () => {
          setSettledRightTex('ch01');
          setIsFlipping(false);
          if (turnShadeRef.current) turnShadeRef.current.opacity = 0;
        },
      });
      gsap.to(bookGroupRef.current.position, { x: 0, duration: 0.65, ease: 'power3.inOut' });
      gsap.to(camera.position, { z: 7.85, x: 0, duration: 0.65, ease: 'power3.inOut' });
      animateShadowFootprint(0, BOOK_W * 2 + 1.05, 0.65);
    }
  }, [page, camera, turningFrontGeo, turningBackGeo]);

  useEffect(() => {
    if (page !== 'ch02' || !gatefoldPivotRef.current || !bookGroupRef.current) return;

    if (wallOpen) {
      setGatefoldVisible(true);
      gsap.to(gatefoldPivotRef.current.rotation, { y: 0, duration: 0.82, ease: 'power3.inOut' });
      gsap.to(bookGroupRef.current.position, { x: -BOOK_W / 2, duration: 0.82, ease: 'power3.inOut' });
      gsap.to(camera.position, { z: 10.25, x: 0, y: -0.04, duration: 0.82, ease: 'power3.inOut' });
      animateShadowFootprint(BOOK_W / 2, BOOK_W * 3 + 1.2, 0.82);
    } else {
      gsap.to(gatefoldPivotRef.current.rotation, {
        y: -Math.PI,
        duration: 0.72,
        ease: 'power3.inOut',
        onComplete: () => setGatefoldVisible(false),
      });
      gsap.to(bookGroupRef.current.position, { x: 0, duration: 0.72, ease: 'power3.inOut' });
      gsap.to(camera.position, { z: 7.85, x: 0, y: -0.04, duration: 0.72, ease: 'power3.inOut' });
      animateShadowFootprint(0, BOOK_W * 2 + 1.05, 0.72);
    }
  }, [wallOpen, page, camera]);

  // Subtle ambient dappled foliage drift
  useFrame(({ clock }) => {
    if (!foliageMeshRef.current) return;
    const t = clock.getElapsedTime();
    foliageMeshRef.current.position.x = Math.sin(t * 0.24) * 0.14;
    foliageMeshRef.current.position.y = Math.cos(t * 0.19) * 0.09;
  });

  const leftPageMap = settledLeftTex === 'ch02' ? textures.ch02Left : textures.ch01Left;
  const rightPageMap =
    settledRightTex === 'ch02'
      ? wallOpen
        ? textures.ch02RightOpen
        : textures.ch02RightClosed
      : textures.ch01Right;

  const pageTopZ = STACK_DEPTH / 2 + 0.009;

  return (
    <>
      <color attach="background" args={['#38684c']} />
      {/* Balanced studio daylight — zero harsh directional shadow-map rectangles on printed pages */}
      <ambientLight intensity={1.08} color="#fffcf5" />
      <directionalLight position={[3.2, 4.0, 8.2]} intensity={1.38} color="#fffaf0" />
      <directionalLight position={[-4.5, -2.0, 4.5]} intensity={0.42} color="#c7d8ff" />

      {/* Full-bleed architectural cutting mat */}
      <mesh position={[0, 0, -STACK_DEPTH / 2 - COVER_THICK - 0.025]}>
        <planeGeometry args={[17.6, 9.9]} />
        <meshStandardMaterial map={textures.matTex} roughness={0.94} metalness={0.0} />
      </mesh>

      {/* Main Passport Book Group */}
      <group ref={bookGroupRef} position={[-BOOK_W / 2, 0, 0]}>
        {/* Wide velvety Gaussian contact drop shadow (resizes smoothly for 1, 2, or 3 panels!) */}
        <mesh
          ref={shadowPlaneRef}
          position={[BOOK_W / 2 + 0.08, -0.1, -STACK_DEPTH / 2 - COVER_THICK - 0.014]}
        >
          <planeGeometry args={[BOOK_W + 0.92, BOOK_H + 0.96]} />
          <meshBasicMaterial map={textures.shadowTex} transparent depthWrite={false} />
        </mesh>

        {/* Physical printed die-cut tabs peeking realistically behind cover */}
        {/* 1. Coastal Lighthouse Postcard ("Greetings from") */}
        <mesh position={[BOOK_W * 0.45, BOOK_H * 0.505, -0.018]} rotation={[0, 0, 0.04]}>
          <planeGeometry args={[1.28, 0.62]} />
          <meshStandardMaterial map={textures.postcardTex} transparent alphaTest={0.05} roughness={0.85} />
        </mesh>
        {/* 2. Illustrated Die-Cut Scholar Badge Sticker */}
        <mesh position={[BOOK_W * 0.92, 0.24, -0.022]} rotation={[0, 0, -0.03]}>
          <planeGeometry args={[0.92, 1.38]} />
          <meshStandardMaterial map={textures.stickerTex} transparent alphaTest={0.05} roughness={0.82} />
        </mesh>
        {/* 3. Coral-Red HELLO Name Tag Corner Peek */}
        <mesh position={[BOOK_W * 0.94, -0.92, -0.026]} rotation={[0, 0, -0.08]}>
          <planeGeometry args={[0.72, 0.86]} />
          <meshStandardMaterial map={textures.redBadgeTex} transparent alphaTest={0.05} roughness={0.8} />
        </mesh>

        {/* Rounded Back Leather Board (offset extra bevel thickness cleanly below stack) */}
        <mesh geometry={backCoverGeo} position={[BOOK_W / 2, 0, -STACK_DEPTH / 2 - COVER_THICK / 2 - 0.015]}>
          <meshStandardMaterial
            color="#1f3170"
            bumpMap={textures.leather.bumpMap}
            bumpScale={0.018}
            roughnessMap={textures.leather.roughnessMap}
            roughness={0.86}
          />
        </mesh>

        {/* Thick Layered Paper Stack Block (visible realistic page thickness along outer edges!) */}
        <mesh position={[BOOK_W / 2 - 0.01, 0, 0]}>
          <boxGeometry args={[BOOK_W - 0.02, BOOK_H - 0.02, STACK_DEPTH]} />
          <meshStandardMaterial attach="material-0" map={textures.edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-1" map={textures.edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-2" map={textures.edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-3" map={textures.edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-4" color="#f4f0e6" roughness={0.9} />
          <meshStandardMaterial attach="material-5" color="#f4f0e6" roughness={0.9} />
        </mesh>

        {/* Static Right Open Page */}
        <mesh
          position={[BOOK_W / 2, 0, pageTopZ]}
          onClick={(e) => {
            if (page === 'ch02') {
              e.stopPropagation();
              onToggleWall();
            }
          }}
        >
          <planeGeometry args={[BOOK_W, BOOK_H]} />
          <meshStandardMaterial map={rightPageMap} roughness={0.88} metalness={0.0} />
        </mesh>

        {/* Soft dynamic shadow cast smoothly onto right stack during active page turn (no harsh rectangle!) */}
        <mesh position={[BOOK_W / 2, 0, pageTopZ + 0.002]} visible={isFlipping}>
          <planeGeometry args={[BOOK_W, BOOK_H]} />
          <meshBasicMaterial ref={turnShadeRef} color="#0c1328" transparent opacity={0} depthWrite={false} />
        </mesh>

        {/* Front Cover Hinged at Spine (x = 0) */}
        <group ref={coverPivotRef} position={[0, 0, STACK_DEPTH / 2 + 0.004]}>
          {/* Outer Rounded Pebbled Leather Front Cover (ExtrudeGeometry spans ±(depth/2 + bevel=0.01) = ±0.034;
              placing at +0.039 puts inner back cap at +0.005, strictly behind leftPage at -0.003!) */}
          <mesh geometry={frontCoverGeo} position={[BOOK_W / 2, 0, COVER_THICK / 2 + 0.015]}>
            <meshStandardMaterial
              attach="material-0"
              map={textures.coverFront}
              bumpMap={textures.leather.bumpMap}
              bumpScale={0.022}
              roughnessMap={textures.leather.roughnessMap}
              roughness={0.78}
              metalness={0.09}
            />
            <meshStandardMaterial
              attach="material-1"
              color="#1c2c66"
              bumpMap={textures.leather.bumpMap}
              bumpScale={0.015}
              roughness={0.86}
            />
          </mesh>

          {/* Left Open Page (strictly in front of cover back-cap when opened -180°) */}
          <mesh position={[BOOK_W / 2, 0, -0.003]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[BOOK_W, BOOK_H]} />
            <meshStandardMaterial map={leftPageMap} roughness={0.88} metalness={0.0} />
          </mesh>
        </group>

        {/* Curved Turning Paper Leaf (S-curve bend, crisp 1536x1980 tex, zero self-shadow band!) */}
        <group ref={turnPivotRef} position={[0, 0, pageTopZ + 0.014]} visible={isFlipping}>
          <mesh geometry={turningFrontGeo}>
            <meshStandardMaterial map={textures.ch01Right} roughness={0.86} side={THREE.FrontSide} />
          </mesh>
          <mesh geometry={turningBackGeo}>
            <meshStandardMaterial map={textures.ch02Left} roughness={0.86} side={THREE.FrontSide} />
          </mesh>
        </group>

        {/* Interactive Ch.02 Gatefold Panel hinged at right edge of coral page (x = BOOK_W) */}
        <group
          ref={gatefoldPivotRef}
          position={[BOOK_W, 0, pageTopZ + 0.008]}
          rotation={[0, -Math.PI, 0]}
          visible={page === 'ch02' && gatefoldVisible}
        >
          {/* Subtle cream fold shadow crease along hinge */}
          <mesh position={[BOOK_W / 2, 0, 0.004]}>
            <planeGeometry args={[BOOK_W, BOOK_H]} />
            <meshStandardMaterial map={textures.ch02Wall} roughness={0.88} />
          </mesh>
          {/* Soft coral backing seen during swing */}
          <mesh position={[BOOK_W / 2, 0, -0.004]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[BOOK_W, BOOK_H]} />
            <meshStandardMaterial color="#e05a65" roughness={0.9} />
          </mesh>
        </group>

        {/* Central Stitched Spine Ridge */}
        <mesh position={[0, 0, 0.02]}>
          <cylinderGeometry args={[0.048, 0.048, BOOK_H + 0.08, 20]} />
          <meshStandardMaterial color="#18275c" roughness={0.82} />
        </mesh>
      </group>

      {/* Unified Drifting Dappled Foliage Canopy Shadow ABOVE both mat and book */}
      <mesh ref={foliageMeshRef} position={[0, 0, 0.94]} renderOrder={10}>
        <planeGeometry args={[18.2, 10.8]} />
        <meshBasicMaterial
          map={textures.foliageTex}
          transparent
          opacity={0.78}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
};

export const ImmersiveBook3D: React.FC<ImmersiveBook3DProps> = (props) => {
  const { onWebGLContextLost, page, wallOpen, onToggleWall } = props;

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, -0.04, 7.55], fov: 36, near: 0.1, far: 40 }}
        gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          const handleLost = (e: Event) => {
            e.preventDefault();
            onWebGLContextLost();
          };
          canvas.addEventListener('webglcontextlost', handleLost, false);
        }}
      >
        <BookScene {...props} />
      </Canvas>

      {/* Single crisp accessible gatefold trigger centered cleanly above bottom scrubber */}
      {page === 'ch02' && (
        <button
          type="button"
          onClick={onToggleWall}
          aria-label={wallOpen ? 'Close 2026 daily study wall gatefold' : 'Open 2026 daily study wall gatefold'}
          className="fixed bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/25 bg-[#1a1b20]/86 px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white shadow-xl backdrop-blur-md transition hover:scale-[1.03] hover:bg-[#1a1b20] focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          {wallOpen ? 'Close Wall ←' : 'Open Daily Wall →'}
        </button>
      )}
    </div>
  );
};

export default ImmersiveBook3D;
