import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { BookSpec } from './bookSpec';
import { buildBook, type BookModel } from './bookModel';
import { loadCoverFonts } from './coverArt';
import { prepareScene } from './prepare';
import { canvas } from './surfaces';

/**
 * One hidden WebGL renderer draws every book on the page into small 2D canvases. A browser allows only a
 * handful of live 3D canvases, and a library can show dozens of books; this way they are all real objects,
 * and a book costs nothing while nobody touches it.
 */
export interface BookPose {
  /** 0 resting on the shelf, 1 lifted and turned to the reader. */
  lift: number;
  /** 0 shut, 1 as far open as it goes on the shelf. */
  open: number;
  tiltX: number;
  tiltY: number;
}
export const AT_REST: BookPose = { lift: 0, open: 0, tiltX: 0, tiltY: 0 };

interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Tight dark line where the book touches the page, and the wide soft shadow it throws. */
  contact: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  cast: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

/** A blurred rectangle: the shadow of something box-shaped under a large soft lamp. */
export function softShadow(blur: number) {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d')!;
  // Drawn out of view so that only its shadow lands on the canvas
  ctx.shadowColor = '#000';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = 256;
  ctx.fillRect(-256 + 32, 32, 64, 64);
  return new THREE.CanvasTexture(c);
}

let studio: Studio | null | undefined;

function getStudio(): Studio | null {
  if (studio !== undefined) return studio;
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.05).texture;
    scene.environmentIntensity = 0.42;
    room.dispose();
    pmrem.dispose();
    const key = new THREE.DirectionalLight('#fff6ea', 1.75);
    key.position.set(-1.7, 3.1, 2.7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.012;
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
    const cool = new THREE.DirectionalLight('#d5e4ff', 0.45);
    cool.position.set(3, 1.2, 1.5);
    const shade = (blur: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: softShadow(blur), color: '#0b1220', transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
      return m;
    };
    const contact = shade(9);
    const cast = shade(30);
    contact.renderOrder = 2;
    scene.add(key, cool, cast, contact);
    const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
    renderer.domElement.addEventListener('webglcontextlost', () => { studio = null; });
    studio = { renderer, scene, camera, contact, cast };
  } catch {
    studio = null;
  }
  return studio;
}

export const canPressBooks = () => getStudio() !== null;

const MAX_MODELS = 8;
/** Recently shown books stay built, so a second hover starts at once. */
const models = new Map<string, BookModel>();
const photos = new Map<string, Promise<HTMLImageElement | null>>();
const photo = (url: string) => {
  let p = photos.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    photos.set(url, p);
  }
  return p;
};

/** Kinds of book whose materials the graphics card has already prepared. */
const prepared = new Set<string>();
/**
 * Preparing a material for the first time can take the graphics card seconds, and drawing with it before
 * it is ready freezes the whole page. So the first book of each kind waits, and the page does not.
 */
async function prepare(spec: BookSpec, model: BookModel) {
  const kind = `${spec.kind}:${spec.coverUrl ? 'photo' : 'print'}`;
  const s = getStudio();
  if (!s || prepared.has(kind)) return;
  s.scene.add(model.group);
  const ready = prepareScene(s.renderer, s.scene, s.camera);
  s.scene.remove(model.group);
  await ready; // what it returns stays alive: the next books use the same materials
  prepared.add(kind);
}

async function modelFor(spec: BookSpec) {
  const known = models.get(spec.key);
  if (known) {
    models.delete(spec.key);
    models.set(spec.key, known);
    return known;
  }
  await loadCoverFonts();
  const img = spec.coverUrl ? await photo(spec.coverUrl) : null;
  const raced = models.get(spec.key);
  if (raced) return raced;
  const model = buildBook(spec, img);
  models.set(spec.key, model);
  for (const [key, old] of models) {
    if (models.size <= MAX_MODELS) break;
    models.delete(key);
    old.dispose();
  }
  return model;
}

function draw(target: HTMLCanvasElement, spec: BookSpec, model: BookModel, pose: BookPose, dark: boolean) {
  const s = getStudio();
  const w = target.width;
  const h = target.height;
  const ctx = target.getContext('2d');
  if (!s || !ctx || !w || !h) return;
  const { renderer, scene, camera } = s;
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x < w || size.y < h) renderer.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
  const H = renderer.getSize(size).y;
  renderer.toneMappingExposure = dark ? 0.98 : 1.06;

  const { group, cover } = model;
  const [, bh, bd] = spec.size;
  group.position.set(0.02 - pose.open * -0.1, bh / 2 + 0.002 + pose.lift * 0.075, 0);
  group.rotation.set(-0.05 * pose.lift + pose.tiltX, 0.6 - pose.lift * 0.24 + pose.tiltY, 0);
  cover.rotation.y = -pose.open * 0.8;
  const elastic = cover.getObjectByName('elastic');
  if (elastic) elastic.visible = pose.open < 0.02;

  // The texture's dark part is half of the plane, so the planes are the size of the book itself
  const yaw = group.rotation.y;
  s.contact.position.set(group.position.x, 0.001, 0);
  s.contact.rotation.y = s.cast.rotation.y = yaw;
  s.contact.scale.set(spec.size[0] * 1.06, bd * 1.35, 1);
  s.contact.material.opacity = (dark ? 0.9 : 0.62) * (1 - pose.lift * 0.62);
  s.cast.position.set(group.position.x + 0.09 + pose.lift * 0.03, 0, -0.1 + pose.lift * 0.06);
  s.cast.scale.set(spec.size[0] * (1.0 + pose.lift * 0.08), bd + 0.3 + pose.lift * 0.1, 1);
  s.cast.material.opacity = (dark ? 0.75 : 0.34) * (1 - pose.lift * 0.18);

  camera.aspect = w / h;
  // Keeps every book the same size on the shelf, whatever the shape of its tile
  const fit = Math.max(1.9, 1.62 / camera.aspect);
  const dist = fit / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const look = new THREE.Vector3(0.03, 0.6, 0);
  camera.position.set(0, look.y + dist * 0.35, dist * 0.937);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  scene.add(group);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  scene.remove(group);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, H - h, w, h, 0, 0, w, h);
}

type Job = { target: HTMLCanvasElement; spec: BookSpec; dark: boolean; done: () => void };
let queue: Job[] = [];
let running = false;
async function run() {
  if (running) return;
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    try {
      const model = await modelFor(job.spec);
      await prepare(job.spec, model);
      draw(job.target, job.spec, model, AT_REST, job.dark);
      job.done();
    } catch (err) {
      console.warn('A book could not be drawn', err);
    }
    // One book per frame keeps scrolling smooth
    await new Promise((r) => { if (document.hidden) setTimeout(r, 0); else requestAnimationFrame(r); });
  }
  running = false;
}

/** Draws a book at rest when its turn comes. Returns a function that gives up its place. */
export function pressBook(target: HTMLCanvasElement, spec: BookSpec, dark: boolean, done: () => void) {
  const job = { target, spec, dark, done };
  queue.push(job);
  void run();
  return () => { queue = queue.filter((j) => j !== job); };
}

/** Draws a book in a pose right away, for a book that is being touched. */
export async function poseBook(target: HTMLCanvasElement, spec: BookSpec, pose: BookPose, dark: boolean) {
  const model = models.get(spec.key) ?? (await modelFor(spec));
  draw(target, spec, model, pose, dark);
}
