import * as THREE from 'three';

/** Same faces three.js draws into a shadow map. */
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

/**
 * Lets the graphics card prepare everything a scene needs, shadows included, without holding the page.
 * Drawing first and preparing on the way (the default) froze the Documents page for up to 2.7 seconds.
 * Returns what must stay alive as long as the scene does.
 */
export async function prepareScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, isGone = () => false) {
  // Reading back compiler logs waits for the compiler; the materials here are all three.js' own
  gl.debug.checkShaderErrors = import.meta.env.DEV;
  const main = gl.compileAsync(scene, camera);

  const kept: THREE.Material[] = [];
  const real = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    real.set(mesh, mesh.material);
    const depth = (m: THREE.Material) => {
      const { map = null, alphaMap = null } = m as THREE.MeshStandardMaterial;
      const d = new THREE.MeshDepthMaterial({ side: SHADOW_SIDE[m.side], map, alphaMap, alphaTest: m.alphaTest });
      kept.push(d);
      return d;
    };
    if (mesh.castShadow) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(depth) : depth(mesh.material);
  });
  const target = new THREE.WebGLRenderTarget(1, 1);
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target); // shadows are drawn off screen, which makes them different programs
  const shadows = gl.compileAsync(scene, camera);
  gl.setRenderTarget(before);
  real.forEach((material, mesh) => { mesh.material = material; });

  await Promise.all([main, shadows]);
  target.dispose();
  // Pictures one at a time, with the page free to move in between
  const pictures = new Set<THREE.Texture>();
  real.forEach((material) => [material].flat().forEach((m) => Object.values(m).forEach((v) => {
    if (v instanceof THREE.Texture) pictures.add(v);
  })));
  for (const picture of pictures) {
    if (isGone()) break;
    gl.initTexture(picture);
    await new Promise((r) => setTimeout(r, 0));
  }
  return () => kept.forEach((m) => m.dispose());
}
