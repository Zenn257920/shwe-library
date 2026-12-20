import * as THREE from "three";
import type { Book, Category } from "./data";

export interface LibraryCallbacks {
  onHover: (title: string | null) => void;
  onPick: (book: Book, categoryName: string) => void;
}

export interface LibraryHandle {
  /** Glide the camera to stand in front of a category's shelf section. */
  focusCategory: (categoryId: string) => void;
  /** Glide to a specific book and highlight its spine in gold. */
  focusBook: (title: string) => void;
  joystick: { x: number; y: number };
  dispose: () => void;
}

const PALETTE = [0x7a1f1f, 0x8c2b1b, 0x6b4226, 0x234434, 0x27355e, 0x5e2733, 0x9a6a1f, 0x3d2b4f];
const TEAK = 0x5d3a1e;
const TEAK_DARK = 0x402812;
const GOLD = 0xc9a227;

// Room: one open hall, 32 x 24, height 7. All 504 books live here,
// grouped by category on shelf sections around the walls plus a
// double-sided central island for the biggest category (programming).
const ROOM_W = 32;
const ROOM_D = 24;
const ROWS = [0.55, 1.55, 2.55, 3.55];

interface ShelfFaceSpec {
  x: number;
  z: number;
  rotY: number;
  width: number;
}

interface CategoryLayout {
  faces: ShelfFaceSpec[];
  /** Where the player stands when this category is selected. */
  stand: { x: number; z: number; yaw: number };
  signWidth: number;
}

const LAYOUT: Record<string, CategoryLayout> = {
  history: {
    faces: [{ x: -9, z: -11.55, rotY: 0, width: 4.4 }],
    stand: { x: -9, z: -8.9, yaw: 0 },
    signWidth: 3.8,
  },
  geography: {
    faces: [{ x: 9, z: -11.55, rotY: 0, width: 4.4 }],
    stand: { x: 9, z: -8.9, yaw: 0 },
    signWidth: 3.8,
  },
  culture: {
    faces: [{ x: -9, z: 11.55, rotY: Math.PI, width: 4.4 }],
    stand: { x: -9, z: 8.9, yaw: Math.PI },
    signWidth: 3.8,
  },
  science: {
    faces: [{ x: 9, z: 11.55, rotY: Math.PI, width: 4.4 }],
    stand: { x: 9, z: 8.9, yaw: Math.PI },
    signWidth: 3.8,
  },
  sports: {
    faces: [{ x: -15.55, z: 0, rotY: Math.PI / 2, width: 4.4 }],
    stand: { x: -12.9, z: 0, yaw: Math.PI / 2 },
    signWidth: 3.8,
  },
  arts: {
    faces: [{ x: 15.55, z: 0, rotY: -Math.PI / 2, width: 4.4 }],
    stand: { x: 12.9, z: 0, yaw: -Math.PI / 2 },
    signWidth: 3.8,
  },
  programming: {
    faces: [
      { x: 0, z: 0.34, rotY: 0, width: 8.8 },
      { x: 0, z: -0.34, rotY: Math.PI, width: 8.8 },
    ],
    stand: { x: 0, z: 3.4, yaw: 0 },
    signWidth: 5.2,
  },
};

interface Slot {
  pos: THREE.Vector3; // centre of the book body, y = shelf board level
  rotY: number;
  w: number;
}

// Deterministic RNG so the shelf layout is stable between loads.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const MM_DIGITS = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];
const mmNum = (n: number) => String(n).replace(/\d/g, (d) => MM_DIGITS[Number(d)]);

/** Lacquer-red category sign with gold border, hung above a shelf section. */
function signTexture(name: string, count: number) {
  return canvasTexture(1024, 224, (c) => {
    c.fillStyle = "#7a1f1f";
    c.fillRect(0, 0, 1024, 224);
    c.strokeStyle = "#c9a227";
    c.lineWidth = 8;
    c.strokeRect(14, 14, 996, 196);
    c.lineWidth = 3;
    c.strokeRect(34, 34, 956, 156);
    c.fillStyle = "#c9a227";
    for (const [x, y] of [[58, 58], [966, 58], [58, 166], [966, 166]] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillRect(-10, -10, 20, 20);
      c.restore();
    }
    c.fillStyle = "#f3e5c3";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const label = `${name} · စာအုပ် ${mmNum(count)} အုပ်`;
    let size = 92;
    c.font = `700 ${size}px "Noto Sans Myanmar", sans-serif`;
    while (c.measureText(label).width > 880 && size > 40) {
      size -= 4;
      c.font = `700 ${size}px "Noto Sans Myanmar", sans-serif`;
    }
    c.fillText(label, 512, 118);
  });
}

// --- Spine atlas -----------------------------------------------------------
// All 504 real spines share a handful of atlas textures and merged geometry,
// instead of 504 individual textures/meshes (which would exhaust mobile GPU
// memory and draw calls). Book bodies are one InstancedMesh.
const CELL_W = 96;
const CELL_H = 320;
const ATLAS_COLS = 21;
const ATLAS_ROWS = 6;
const CELLS_PER_ATLAS = ATLAS_COLS * ATLAS_ROWS; // 126 -> 4 atlases for 504

function drawSpine(c: CanvasRenderingContext2D, ox: number, oy: number, title: string, color: number) {
  c.save();
  c.translate(ox, oy);
  c.fillStyle = "#" + color.toString(16).padStart(6, "0");
  c.fillRect(0, 0, CELL_W, CELL_H);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.fillRect(0, 0, 8, CELL_H);
  c.fillRect(CELL_W - 8, 0, 8, CELL_H);
  c.fillStyle = "#c9a227";
  c.fillRect(12, 18, CELL_W - 24, 3);
  c.fillRect(12, 27, CELL_W - 24, 2);
  c.fillRect(12, CELL_H - 21, CELL_W - 24, 3);
  c.fillRect(12, CELL_H - 29, CELL_W - 24, 2);
  // cream label
  c.fillStyle = "#f3e5c3";
  c.fillRect(15, 44, CELL_W - 30, CELL_H - 88);
  c.strokeStyle = "#b08d2f";
  c.lineWidth = 2;
  c.strokeRect(15, 44, CELL_W - 30, CELL_H - 88);
  c.translate(CELL_W / 2, CELL_H / 2);
  c.rotate(-Math.PI / 2);
  c.fillStyle = "#3a2410";
  c.textAlign = "center";
  c.textBaseline = "middle";
  let size = 27;
  c.font = `600 ${size}px "Noto Sans Myanmar", sans-serif`;
  while (c.measureText(title).width > CELL_H - 104 && size > 12) {
    size -= 1;
    c.font = `600 ${size}px "Noto Sans Myanmar", sans-serif`;
  }
  c.fillText(title, 0, 0);
  c.restore();
}

function windowTexture() {
  return canvasTexture(512, 768, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 768);
    sky.addColorStop(0, "#f7c873");
    sky.addColorStop(0.55, "#ee9a52");
    sky.addColorStop(1, "#c95d3a");
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 768);
    c.fillStyle = "#fff3d6";
    c.beginPath();
    c.arc(256, 430, 62, 0, Math.PI * 2);
    c.fill();
    const pagoda = (x: number, base: number, w: number, h: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - w / 2, base);
      c.lineTo(x - w / 2, base - h * 0.35);
      c.lineTo(x - w * 0.32, base - h * 0.35);
      c.lineTo(x - w * 0.32, base - h * 0.55);
      c.lineTo(x - w * 0.16, base - h * 0.55);
      c.quadraticCurveTo(x - w * 0.14, base - h * 0.85, x, base - h);
      c.quadraticCurveTo(x + w * 0.14, base - h * 0.85, x + w * 0.16, base - h * 0.55);
      c.lineTo(x + w * 0.32, base - h * 0.55);
      c.lineTo(x + w * 0.32, base - h * 0.35);
      c.lineTo(x + w / 2, base - h * 0.35);
      c.lineTo(x + w / 2, base);
      c.closePath();
      c.fill();
    };
    pagoda(90, 700, 150, 300, "#8a4a33");
    pagoda(430, 710, 170, 360, "#7c3f2c");
    pagoda(256, 730, 230, 520, "#5e2f22");
    c.fillStyle = "#4a251b";
    c.fillRect(0, 700, 512, 68);
  });
}

function floorTexture() {
  const tex = canvasTexture(512, 512, (c) => {
    c.fillStyle = "#6e4525";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#754b29" : "#684020";
      c.fillRect(0, i * 64, 512, 64);
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.fillRect(0, i * 64, 512, 3);
      c.fillRect((i * 197) % 512, i * 64, 3, 64);
      c.strokeStyle = "rgba(60,35,15,0.25)";
      for (let g = 0; g < 5; g++) {
        c.beginPath();
        const y = i * 64 + 10 + g * 12;
        c.moveTo(0, y);
        c.bezierCurveTo(170, y + 4, 340, y - 4, 512, y + 2);
        c.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  return tex;
}

function rugTexture() {
  return canvasTexture(512, 384, (c) => {
    c.fillStyle = "#7a1f1f";
    c.fillRect(0, 0, 512, 384);
    c.strokeStyle = "#c9a227";
    c.lineWidth = 6;
    c.strokeRect(18, 18, 476, 348);
    c.lineWidth = 2;
    c.strokeRect(38, 38, 436, 308);
    c.fillStyle = "rgba(201,162,39,0.5)";
    for (let x = 80; x < 512; x += 72)
      for (let y = 80; y < 384; y += 72) {
        c.save();
        c.translate(x, y);
        c.rotate(Math.PI / 4);
        c.fillRect(-11, -11, 22, 22);
        c.restore();
      }
  });
}

interface PlacedBook {
  book: Book;
  categoryName: string;
  center: THREE.Vector3; // spine centre
  dir: THREE.Vector3; // facing out of the shelf
  rotY: number;
  w: number;
  h: number;
  color: number;
}

export async function createLibrary(
  canvas: HTMLCanvasElement,
  categories: Category[],
  cb: LibraryCallbacks
): Promise<LibraryHandle> {
  try {
    await Promise.race([
      document.fonts.load('600 44px "Noto Sans Myanmar"'),
      document.fonts.load('700 44px "Noto Sans Myanmar"'),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {}

  const rand = mulberry32(20261220);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a1a0e);
  scene.fog = new THREE.Fog(0x2a1a0e, 24, 58);

  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 90);
  const player = new THREE.Vector3(0, 1.65, 9.6);
  let yaw = 0; // looking toward -z, at the programming island
  let pitch = -0.02;

  scene.add(new THREE.AmbientLight(0xffe6c0, 0.85));
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.6);
  sun.position.set(0, 6, -16);
  scene.add(sun);
  for (const [x, z] of [[-8, -5], [8, -5], [-8, 5], [8, 5]] as const) {
    const p = new THREE.PointLight(0xffb45e, 34, 20, 1.8);
    p.position.set(x, 4.6, z);
    scene.add(p);
  }

  const mat = (color: number, rough = 0.85) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough });
  const teak = mat(TEAK);
  const teakDark = mat(TEAK_DARK);
  const goldMat = mat(GOLD, 0.4);

  // --- Room shell ---
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_W, ROOM_D),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.8 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  for (const z of [7.2, -7.2]) {
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 5.2),
      new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.95 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.02, z);
    scene.add(rug);
  }

  const wallMat = mat(0xe8d5ae, 0.95);
  const mkWall = (w: number, x: number, z: number, rotY: number) => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 7), wallMat);
    wall.position.set(x, 3.5, z);
    wall.rotation.y = rotY;
    scene.add(wall);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.12), teakDark);
    trim.position.set(x, 0.45, z);
    trim.rotation.y = rotY;
    trim.translateZ(0.05);
    scene.add(trim);
  };
  mkWall(ROOM_W, 0, -ROOM_D / 2, 0);
  mkWall(ROOM_W, 0, ROOM_D / 2, Math.PI);
  mkWall(ROOM_D, -ROOM_W / 2, 0, Math.PI / 2);
  mkWall(ROOM_D, ROOM_W / 2, 0, -Math.PI / 2);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), mat(0x4a2f18));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 7;
  scene.add(ceil);
  for (let x = -14; x <= 14; x += 4) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, ROOM_D), teakDark);
    beam.position.set(x, 6.75, 0);
    scene.add(beam);
  }

  // Arched windows with Bagan view, in the gaps between shelf sections
  const winTex = windowTexture();
  const mkWindow = (x: number, z: number, rotY: number, w = 3.2, h = 4.8) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(-w / 2, h - w / 2);
    shape.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
    shape.lineTo(w / 2, 0);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 24);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h);
    const frame = new THREE.Mesh(geo, teakDark);
    frame.scale.set(1.09, 1.04, 1);
    const glass = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: winTex }));
    const g = new THREE.Group();
    g.add(frame, glass);
    glass.position.z = 0.03;
    g.position.set(x, 0.9, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  mkWindow(0, -11.95, 0, 5.2, 5.6);
  mkWindow(0, 11.95, Math.PI, 4.2, 5);
  mkWindow(-15.95, -7.5, Math.PI / 2);
  mkWindow(-15.95, 7.5, Math.PI / 2);
  mkWindow(15.95, -7.5, -Math.PI / 2);
  mkWindow(15.95, 7.5, -Math.PI / 2);

  // --- Shelf sections, grouped by category ---
  const colliders: THREE.Box3[] = [];
  const placed: PlacedBook[] = [];
  const fillerSlots: { slot: Slot; h: number; color: number }[] = [];

  const mkShelfFace = (spec: ShelfFaceSpec): Slot[] => {
    const { x, z, rotY, width } = spec;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const side = new THREE.BoxGeometry(0.12, 4.7, 0.6);
    for (const sx of [-width / 2, width / 2]) {
      const s = new THREE.Mesh(side, teak);
      s.position.set(sx, 2.35, 0);
      g.add(s);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, 4.7, 0.08), teakDark);
    back.position.set(0, 2.35, -0.28);
    g.add(back);
    const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.16, 0.75), teak);
    top.position.set(0, 4.78, 0);
    g.add(top);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.1, 0.1), goldMat);
    crest.position.set(0, 4.62, 0.34);
    g.add(crest);
    for (const y of ROWS) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.6), teak);
      board.position.set(0, y - 0.05, 0);
      g.add(board);
    }
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.5, 0.7), teakDark);
    plinth.position.set(0, 0.25, 0);
    g.add(plinth);
    scene.add(g);
    colliders.push(new THREE.Box3().setFromObject(g));

    const dir = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    const right = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
    const slots: Slot[] = [];
    for (const y of ROWS) {
      let cursor = -width / 2 + 0.18;
      while (cursor < width / 2 - 0.3) {
        const w = 0.15 + rand() * 0.13;
        const center = cursor + w / 2;
        const pos = new THREE.Vector3(x, y, z)
          .addScaledVector(right, center)
          .addScaledVector(dir, 0.02);
        slots.push({ pos, rotY, w });
        cursor += w + 0.012;
      }
    }
    return slots;
  };

  const mkSign = (name: string, count: number, spec: ShelfFaceSpec, signWidth: number) => {
    const dir = new THREE.Vector3(Math.sin(spec.rotY), 0, Math.cos(spec.rotY));
    const g = new THREE.Group();
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(signWidth + 0.16, 0.94, 0.08),
      teakDark
    );
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(signWidth, 0.82),
      new THREE.MeshStandardMaterial({ map: signTexture(name, count), roughness: 0.8 })
    );
    face.position.z = 0.05;
    g.add(backing, face);
    g.position.set(spec.x, 5.42, spec.z).addScaledVector(dir, 0.3);
    g.rotation.y = spec.rotY;
    scene.add(g);
  };

  let colorIdx = 0;
  for (const category of categories) {
    const layout = LAYOUT[category.id];
    if (!layout) continue;
    const slots: Slot[] = [];
    for (const face of layout.faces) {
      slots.push(...mkShelfFace(face));
      mkSign(category.name, category.books.length, face, layout.signWidth);
    }
    // Spread the real books evenly through the section's slots;
    // the rest become plain filler spines so shelves look full.
    const realIdx = new Set<number>();
    const n = Math.min(category.books.length, slots.length);
    for (let i = 0; i < n; i++)
      realIdx.add(Math.floor(((i + 0.5) * slots.length) / n));
    let bookIdx = 0;
    slots.forEach((slot, i) => {
      const color = PALETTE[colorIdx++ % PALETTE.length];
      if (realIdx.has(i) && bookIdx < category.books.length) {
        const book = category.books[bookIdx++];
        const h = 0.68 + Math.min(0.14, Math.log10(Math.max(book.length, 100)) / 40);
        const dir = new THREE.Vector3(Math.sin(slot.rotY), 0, Math.cos(slot.rotY));
        const center = slot.pos.clone();
        center.y += h / 2;
        center.addScaledVector(dir, 0.215);
        placed.push({ book, categoryName: category.name, center, dir, rotY: slot.rotY, w: slot.w, h, color });
      } else {
        fillerSlots.push({
          slot,
          h: 0.58 + rand() * 0.2,
          color: new THREE.Color(color).multiplyScalar(0.75).getHex(),
        });
      }
    });
  }

  // Central island end caps + top slab (programming section)
  for (const sx of [-4.46, 4.46]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.7, 1.34), teak);
    cap.position.set(sx, 2.35, 0);
    scene.add(cap);
  }
  const islandTop = new THREE.Mesh(new THREE.BoxGeometry(9.15, 0.16, 1.5), teak);
  islandTop.position.set(0, 4.9, 0);
  scene.add(islandTop);

  // --- Book bodies: one InstancedMesh for real + filler books ---
  const allSlots: { slot: Slot; h: number; color: number }[] = [
    ...placed.map((p) => ({
      slot: {
        pos: p.center.clone().addScaledVector(p.dir, -0.215).setY(p.center.y - p.h / 2),
        rotY: p.rotY,
        w: p.w,
      },
      h: p.h,
      color: p.color,
    })),
    ...fillerSlots,
  ];
  const bodyMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 0.42),
    new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    allSlots.length
  );
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    allSlots.forEach((entry, i) => {
      const { slot, h } = entry;
      e.set(0, slot.rotY, 0);
      q.setFromEuler(e);
      s.set(slot.w, h, 1);
      const pos = slot.pos.clone();
      pos.y += h / 2;
      m.compose(pos, q, s);
      bodyMesh.setMatrixAt(i, m);
      col.setHex(entry.color);
      bodyMesh.setColorAt(i, col);
    });
    bodyMesh.instanceMatrix.needsUpdate = true;
    if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
  }
  scene.add(bodyMesh);

  // --- Real spines: merged quads over a few atlas textures ---
  const spineMeshes: THREE.Mesh[] = [];
  const byTitle = new Map<string, PlacedBook>();
  {
    const atlasCount = Math.ceil(placed.length / CELLS_PER_ATLAS);
    for (let a = 0; a < atlasCount; a++) {
      const slice = placed.slice(a * CELLS_PER_ATLAS, (a + 1) * CELLS_PER_ATLAS);
      const canvas = document.createElement("canvas");
      canvas.width = ATLAS_COLS * CELL_W;
      canvas.height = ATLAS_ROWS * CELL_H;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#2a1a0e";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      slice.forEach((p, i) => {
        const cx = (i % ATLAS_COLS) * CELL_W;
        const cy = Math.floor(i / ATLAS_COLS) * CELL_H;
        drawSpine(ctx, cx, cy, p.book.title, p.color);
        byTitle.set(p.book.title, p);
      });
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const positions = new Float32Array(slice.length * 4 * 3);
      const normals = new Float32Array(slice.length * 4 * 3);
      const uvs = new Float32Array(slice.length * 4 * 2);
      const index: number[] = [];
      slice.forEach((p, i) => {
        const right = new THREE.Vector3(Math.cos(p.rotY), 0, -Math.sin(p.rotY));
        const hw = p.w / 2;
        const hh = p.h / 2;
        const corners = [
          p.center.clone().addScaledVector(right, -hw).add(new THREE.Vector3(0, -hh, 0)),
          p.center.clone().addScaledVector(right, hw).add(new THREE.Vector3(0, -hh, 0)),
          p.center.clone().addScaledVector(right, hw).add(new THREE.Vector3(0, hh, 0)),
          p.center.clone().addScaledVector(right, -hw).add(new THREE.Vector3(0, hh, 0)),
        ];
        corners.forEach((v, k) => {
          positions.set([v.x, v.y, v.z], (i * 4 + k) * 3);
          normals.set([p.dir.x, 0, p.dir.z], (i * 4 + k) * 3);
        });
        const cx = i % ATLAS_COLS;
        const cy = Math.floor(i / ATLAS_COLS);
        const inset = 1.5;
        const u0 = (cx * CELL_W + inset) / canvas.width;
        const u1 = ((cx + 1) * CELL_W - inset) / canvas.width;
        const v1 = 1 - (cy * CELL_H + inset) / canvas.height;
        const v0 = 1 - ((cy + 1) * CELL_H - inset) / canvas.height;
        uvs.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 4 * 2);
        const b = i * 4;
        index.push(b, b + 1, b + 2, b, b + 2, b + 3);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(index);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })
      );
      mesh.userData.books = slice;
      scene.add(mesh);
      spineMeshes.push(mesh);
    }
  }

  // Gold highlight quad over the selected book's spine
  const highlight = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffc94d,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  highlight.visible = false;
  scene.add(highlight);
  const setHighlight = (p: PlacedBook | null) => {
    if (!p) {
      highlight.visible = false;
      return;
    }
    highlight.visible = true;
    highlight.position.copy(p.center).addScaledVector(p.dir, 0.012);
    highlight.rotation.set(0, p.rotY, 0);
    highlight.scale.set(p.w + 0.05, p.h + 0.05, 1);
  };

  // Pillars, tables, lanterns
  for (const [x, z] of [[-12.5, 7], [12.5, 7], [-12.5, -7], [12.5, -7]] as const) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7, 12), teak);
    pillar.position.set(x, 3.5, z);
    scene.add(pillar);
    for (const y of [1.1, 5.6]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.18, 12), goldMat);
      band.position.set(x, y, z);
      scene.add(band);
    }
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(x - 0.45, 0, z - 0.45),
        new THREE.Vector3(x + 0.45, 7, z + 0.45)
      )
    );
  }

  const mkTable = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.3), teak);
    top.position.y = 0.95;
    g.add(top);
    for (const [lx, lz] of [[-1.65, -0.5], [1.65, -0.5], [-1.65, 0.5], [1.65, 0.5]] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), teakDark);
      leg.position.set(lx, 0.47, lz);
      g.add(leg);
    }
    for (let i = 0; i < 3; i++) {
      const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.09, 0.22), mat(0xe6d3a3));
      bundle.position.set(-1.1 + i * 0.15, 1.06 + i * 0.095, -0.25);
      bundle.rotation.y = (rand() - 0.5) * 0.3;
      g.add(bundle);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.24), mat(0x7a1f1f));
      strap.position.copy(bundle.position);
      strap.rotation.y = bundle.rotation.y;
      g.add(strap);
    }
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.55 - i * 0.06, 0.11, 0.4),
        mat(PALETTE[i % PALETTE.length])
      );
      b.position.set(1.15, 1.07 + i * 0.115, 0.15);
      b.rotation.y = (rand() - 0.5) * 0.4;
      g.add(b);
    }
    scene.add(g);
    colliders.push(new THREE.Box3().setFromObject(g));
  };
  mkTable(-9, -6.5, 0);
  mkTable(9, 6.5, 0);
  mkTable(9, -6.5, 0);
  mkTable(-9, 6.5, 0);

  const lanterns: THREE.Group[] = [];
  for (const [x, z] of [[-8, 3.5], [8, 3.5], [-8, -3.5], [8, -3.5], [0, 7], [0, -7]] as const) {
    const g = new THREE.Group();
    g.position.set(x, 7, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 6), teakDark);
    cord.position.y = -0.95;
    g.add(cord);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.3, 0.42, 10, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xffc978,
        emissive: 0xff9a3c,
        emissiveIntensity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    shade.position.y = -2.1;
    g.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe2ae })
    );
    bulb.position.y = -2.22;
    g.add(bulb);
    scene.add(g);
    lanterns.push(g);
  }

  // --- Camera glide (category select + catalogue jump) ---
  interface Glide {
    t: number;
    dur: number;
    points: THREE.Vector3[]; // path, possibly via an aisle waypoint
    lengths: number[]; // cumulative segment lengths
    total: number;
    fromYaw: number;
    toYaw: number;
    fromPitch: number;
    toPitch: number;
  }
  let glide: Glide | null = null;
  const startGlide = (toPos: THREE.Vector3, toYaw: number, toPitch: number) => {
    let dy = toYaw - yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const from = player.clone();
    const points = [from, toPos];
    // If the straight path would clip the central island, route via the
    // nearer aisle (south or north of it) instead of through the shelves.
    const inIsland = (x: number, z: number) => Math.abs(x) < 5.1 && Math.abs(z) < 1.3;
    let clips = false;
    for (let i = 1; i < 40 && !clips; i++) {
      const k = i / 40;
      clips = inIsland(from.x + (toPos.x - from.x) * k, from.z + (toPos.z - from.z) * k);
    }
    if (clips && !inIsland(from.x, from.z) && !inIsland(toPos.x, toPos.z)) {
      const side = (from.z + toPos.z) / 2 >= 0 ? 4.3 : -4.3;
      points.splice(1, 0, new THREE.Vector3(0, 1.65, side));
    }
    const lengths = [0];
    for (let i = 1; i < points.length; i++)
      lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
    const total = lengths[lengths.length - 1];
    glide = {
      t: 0,
      dur: THREE.MathUtils.clamp(total / 9, 0.7, 1.9),
      points,
      lengths,
      total,
      fromYaw: yaw,
      toYaw: yaw + dy,
      fromPitch: pitch,
      toPitch,
    };
  };

  const focusCategory = (categoryId: string) => {
    const layout = LAYOUT[categoryId];
    if (!layout) return;
    setHighlight(null);
    startGlide(
      new THREE.Vector3(layout.stand.x, 1.65, layout.stand.z),
      layout.stand.yaw,
      0.06
    );
  };

  const focusBook = (title: string) => {
    const p = byTitle.get(title);
    if (!p) return;
    setHighlight(p);
    const toPos = p.center.clone().addScaledVector(p.dir, 2.3);
    toPos.y = 1.65;
    toPos.x = THREE.MathUtils.clamp(toPos.x, -15.1, 15.1);
    toPos.z = THREE.MathUtils.clamp(toPos.z, -11.1, 11.1);
    const look = p.center.clone().sub(toPos);
    startGlide(
      toPos,
      Math.atan2(-look.x, -look.z),
      Math.atan2(look.y, Math.hypot(look.x, look.z))
    );
  };

  // --- Controls ---
  const keys = new Set<string>();
  const joystick = { x: 0, y: 0 };
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (down) {
      keys.add(k);
      glide = null;
    } else keys.delete(k);
  };
  const kd = onKey(true);
  const ku = onKey(false);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);

  const raycaster = new THREE.Raycaster();
  const pickAt = (clientX: number, clientY: number): PlacedBook | null => {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(spineMeshes, false);
    if (!hits.length || hits[0].faceIndex == null) return null;
    const books = hits[0].object.userData.books as PlacedBook[];
    return books[Math.floor(hits[0].faceIndex / 2)] ?? null;
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let downT = 0;
  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    glide = null;
    lastX = downX = e.clientX;
    lastY = downY = e.clientY;
    downT = performance.now();
    canvas.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (dragging) {
      yaw -= (e.clientX - lastX) * 0.0042;
      pitch = THREE.MathUtils.clamp(pitch - (e.clientY - lastY) * 0.0042, -1.1, 1.1);
      lastX = e.clientX;
      lastY = e.clientY;
    } else if (e.pointerType === "mouse") {
      const p = pickAt(e.clientX, e.clientY);
      cb.onHover(p ? p.book.title : null);
      canvas.style.cursor = p ? "pointer" : "grab";
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved < 7 && performance.now() - downT < 400) {
      const p = pickAt(e.clientX, e.clientY);
      if (p) {
        setHighlight(p);
        cb.onPick(p.book, p.categoryName);
      }
    }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.style.touchAction = "none";
  canvas.style.cursor = "grab";

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  const clock = new THREE.Clock();
  let raf = 0;
  const animate = () => {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (glide) {
      if (Math.hypot(joystick.x, joystick.y) > 0.1) {
        glide = null;
      } else {
        glide.t += dt / glide.dur;
        const k = Math.min(glide.t, 1);
        const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const dist = ease * glide.total;
        let seg = 1;
        while (seg < glide.lengths.length - 1 && glide.lengths[seg] < dist) seg++;
        const segLen = glide.lengths[seg] - glide.lengths[seg - 1] || 1;
        player.lerpVectors(
          glide.points[seg - 1],
          glide.points[seg],
          (dist - glide.lengths[seg - 1]) / segLen
        );
        yaw = glide.fromYaw + (glide.toYaw - glide.fromYaw) * ease;
        pitch = glide.fromPitch + (glide.toPitch - glide.fromPitch) * ease;
        if (k >= 1) glide = null;
      }
    }

    let fwd = 0;
    let strafe = 0;
    if (keys.has("w") || keys.has("arrowup")) fwd += 1;
    if (keys.has("s") || keys.has("arrowdown")) fwd -= 1;
    if (keys.has("a") || keys.has("arrowleft")) strafe -= 1;
    if (keys.has("d") || keys.has("arrowright")) strafe += 1;
    fwd += -joystick.y;
    strafe += joystick.x;
    const len = Math.hypot(fwd, strafe);
    if (len > 0.01) {
      const speed = 3.6 * Math.min(len, 1);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const dx = ((-sin * fwd + cos * strafe) / Math.max(len, 1)) * speed * dt;
      const dz = ((-cos * fwd - sin * strafe) / Math.max(len, 1)) * speed * dt;
      const tryMove = (nx: number, nz: number) => {
        const p = new THREE.Vector3(nx, 1, nz);
        for (const box of colliders) {
          if (box.clone().expandByScalar(0.42).containsPoint(p)) return false;
        }
        player.x = nx;
        player.z = nz;
        return true;
      };
      const nx = THREE.MathUtils.clamp(player.x + dx, -15.1, 15.1);
      const nz = THREE.MathUtils.clamp(player.z + dz, -11.1, 11.1);
      if (!tryMove(nx, nz)) {
        if (!tryMove(nx, player.z)) tryMove(player.x, nz);
      }
    }

    camera.position.copy(player);
    camera.rotation.order = "YXZ";
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;

    lanterns.forEach((l, i) => {
      l.rotation.z = Math.sin(t * 0.7 + i * 1.7) * 0.035;
      l.rotation.x = Math.cos(t * 0.55 + i * 2.3) * 0.03;
    });

    if (highlight.visible) {
      (highlight.material as THREE.MeshBasicMaterial).opacity =
        0.3 + Math.sin(t * 4) * 0.16;
    }

    renderer.render(scene, camera);
  };
  animate();

  return {
    focusCategory,
    focusBook,
    joystick,
    dispose: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      renderer.dispose();
    },
  };
}
