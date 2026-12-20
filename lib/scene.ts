import * as THREE from "three";
import type { Book } from "./data";

export interface LibraryCallbacks {
  onHover: (title: string | null) => void;
  onPick: (book: Book) => void;
}

export interface LibraryHandle {
  setHall: (books: Book[]) => void;
  focusBook: (title: string) => void;
  joystick: { x: number; y: number };
  dispose: () => void;
}

const PALETTE = [0x7a1f1f, 0x8c2b1b, 0x6b4226, 0x234434, 0x27355e, 0x5e2733, 0x9a6a1f, 0x3d2b4f];
const TEAK = 0x5d3a1e;
const TEAK_DARK = 0x402812;
const GOLD = 0xc9a227;

interface Slot {
  pos: THREE.Vector3;
  rotY: number;
  rowY: number;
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

function spineTexture(title: string, color: number) {
  return canvasTexture(160, 640, (c) => {
    c.fillStyle = "#" + color.toString(16).padStart(6, "0");
    c.fillRect(0, 0, 160, 640);
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(0, 0, 14, 640);
    c.fillRect(146, 0, 14, 640);
    c.fillStyle = "#c9a227";
    c.fillRect(18, 36, 124, 5);
    c.fillRect(18, 52, 124, 3);
    c.fillRect(18, 584, 124, 5);
    c.fillRect(18, 568, 124, 3);
    // cream label
    c.fillStyle = "#f3e5c3";
    c.fillRect(24, 84, 112, 452);
    c.strokeStyle = "#b08d2f";
    c.lineWidth = 3;
    c.strokeRect(24, 84, 112, 452);
    c.save();
    c.translate(80, 310);
    c.rotate(-Math.PI / 2);
    c.fillStyle = "#3a2410";
    c.textAlign = "center";
    c.textBaseline = "middle";
    let size = 44;
    c.font = `600 ${size}px "Noto Sans Myanmar", sans-serif`;
    while (c.measureText(title).width > 420 && size > 20) {
      size -= 2;
      c.font = `600 ${size}px "Noto Sans Myanmar", sans-serif`;
    }
    c.fillText(title, 0, 0);
    c.restore();
  });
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
    // Bagan pagoda silhouettes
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
      c.fillRect(((i * 197) % 512), i * 64, 3, 64);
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
  tex.repeat.set(6, 5);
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

export async function createLibrary(
  canvas: HTMLCanvasElement,
  cb: LibraryCallbacks
): Promise<LibraryHandle> {
  try {
    await Promise.race([
      document.fonts.load('600 44px "Noto Sans Myanmar"'),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {}

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a1a0e);
  scene.fog = new THREE.Fog(0x2a1a0e, 18, 42);

  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 80);
  const player = new THREE.Vector3(0, 1.65, 8.4);
  let yaw = 0; // looking toward -z
  let pitch = -0.02;

  scene.add(new THREE.AmbientLight(0xffe6c0, 0.85));
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.6);
  sun.position.set(0, 6, -14);
  scene.add(sun);
  for (const [x, z] of [[-6, 2], [6, 2], [0, -5]] as const) {
    const p = new THREE.PointLight(0xffb45e, 30, 16, 1.8);
    p.position.set(x, 4.6, z);
    scene.add(p);
  }

  const mat = (color: number, rough = 0.85) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough });
  const teak = mat(TEAK);
  const teakDark = mat(TEAK_DARK);
  const goldMat = mat(GOLD, 0.4);

  // Room shell: 26 x 20, height 7
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 20),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.8 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 6.4),
    new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, 2.6);
  scene.add(rug);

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
  mkWall(26, 0, -10, 0);
  mkWall(26, 0, 10, Math.PI);
  mkWall(20, -13, 0, Math.PI / 2);
  mkWall(20, 13, 0, -Math.PI / 2);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), mat(0x4a2f18));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 7;
  scene.add(ceil);
  for (let x = -10; x <= 10; x += 4) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 20), teakDark);
    beam.position.set(x, 6.75, 0);
    scene.add(beam);
  }

  // Arched windows with Bagan view
  const winTex = windowTexture();
  const mkWindow = (x: number, z: number, rotY: number, w = 3.4, h = 5) => {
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
    const glass = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: winTex })
    );
    const g = new THREE.Group();
    g.add(frame, glass);
    glass.position.z = 0.03;
    g.position.set(x, 0.9, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  mkWindow(0, -9.95, 0, 5.2, 5.6);
  mkWindow(-12.95, -0.8, Math.PI / 2);
  mkWindow(12.95, -0.8, -Math.PI / 2);
  mkWindow(-4.2, -9.95, 0, 2.2, 4.4);
  mkWindow(4.2, -9.95, 0, 2.2, 4.4);

  // Shelf faces + slots
  const slots: Slot[] = [];
  const colliders: THREE.Box3[] = [];
  const UNIT_W = 4.4;
  const ROWS = [0.55, 1.55, 2.55, 3.55];

  const mkShelfFace = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const side = new THREE.BoxGeometry(0.12, 4.7, 0.6);
    for (const sx of [-UNIT_W / 2, UNIT_W / 2]) {
      const s = new THREE.Mesh(side, teak);
      s.position.set(sx, 2.35, 0);
      g.add(s);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W, 4.7, 0.08), teakDark);
    back.position.set(0, 2.35, -0.28);
    g.add(back);
    const top = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W + 0.3, 0.16, 0.75), teak);
    top.position.set(0, 4.78, 0);
    g.add(top);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W + 0.3, 0.1, 0.1), goldMat);
    crest.position.set(0, 4.62, 0.34);
    g.add(crest);
    for (const y of ROWS) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W, 0.09, 0.6), teak);
      board.position.set(0, y - 0.05, 0);
      g.add(board);
    }
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W + 0.2, 0.5, 0.7), teakDark);
    plinth.position.set(0, 0.25, 0);
    g.add(plinth);
    scene.add(g);

    const dir = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    const right = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
    for (const y of ROWS) {
      let cursor = -UNIT_W / 2 + 0.18;
      while (cursor < UNIT_W / 2 - 0.3) {
        const w = 0.15 + Math.random() * 0.13;
        const center = cursor + w / 2;
        const pos = new THREE.Vector3(x, y, z)
          .addScaledVector(right, center)
          .addScaledVector(dir, 0.02);
        slots.push({ pos, rotY, rowY: y });
        (slots[slots.length - 1] as any).w = w;
        cursor += w + 0.012;
      }
    }
    const box = new THREE.Box3().setFromObject(g);
    colliders.push(box);
  };

  mkShelfFace(-8.3, -9.6, 0);
  mkShelfFace(8.3, -9.6, 0);
  mkShelfFace(-8.3, 9.6, Math.PI);
  mkShelfFace(8.3, 9.6, Math.PI);
  mkShelfFace(-12.6, -6.2, Math.PI / 2);
  mkShelfFace(-12.6, 4.6, Math.PI / 2);
  mkShelfFace(12.6, -6.2, -Math.PI / 2);
  mkShelfFace(12.6, 4.6, -Math.PI / 2);
  // centre double-sided units
  mkShelfFace(-4.9, -2.2, Math.PI / 2);
  mkShelfFace(-5.55, -2.2, -Math.PI / 2);
  mkShelfFace(4.9, -2.2, -Math.PI / 2);
  mkShelfFace(5.55, -2.2, Math.PI / 2);

  // Pillars, tables, lanterns, palm-leaf bundles
  for (const [x, z] of [[-8, 5], [8, 5], [-8, -6.5], [8, -6.5]] as const) {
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
    // palm-leaf manuscript bundles + stacked books
    for (let i = 0; i < 3; i++) {
      const bundle = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.09, 0.22),
        mat(0xe6d3a3)
      );
      bundle.position.set(-1.1 + i * 0.15, 1.06 + i * 0.095, -0.25);
      bundle.rotation.y = (Math.random() - 0.5) * 0.3;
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
      b.rotation.y = (Math.random() - 0.5) * 0.4;
      g.add(b);
    }
    scene.add(g);
    colliders.push(new THREE.Box3().setFromObject(g));
  };
  mkTable(0, 4.6, 0);
  mkTable(0, -6.8, 0);

  const lanterns: THREE.Group[] = [];
  for (const [x, z] of [[-6, 2], [6, 2], [0, -5], [-6, -6], [6, -6], [0, 6.5]] as const) {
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

  // Books
  const bookGroup = new THREE.Group();
  scene.add(bookGroup);
  const spineTexCache = new Map<string, THREE.Texture>();
  const realMeshes = new Map<string, THREE.Mesh>();
  let highlightTitle: string | null = null;

  const setHall = (books: Book[]) => {
    bookGroup.clear();
    realMeshes.clear();
    const stride = Math.max(1, Math.floor(slots.length / Math.max(books.length, 1)));
    const realSlotIdx = new Set<number>();
    for (let i = 0; i < books.length; i++) realSlotIdx.add(i * stride);
    let bookIdx = 0;
    slots.forEach((slot, i) => {
      const w = (slot as any).w as number;
      const isReal = realSlotIdx.has(i) && bookIdx < books.length;
      const book = isReal ? books[bookIdx++] : null;
      const h = book
        ? 0.68 + Math.min(0.14, Math.log10(Math.max(book.length, 100)) / 40)
        : 0.58 + Math.random() * 0.2;
      const color = PALETTE[i % PALETTE.length];
      const geo = new THREE.BoxGeometry(w, h, 0.42);
      let mesh: THREE.Mesh;
      if (book) {
        let tex = spineTexCache.get(book.title);
        if (!tex) {
          tex = spineTexture(book.title, color);
          spineTexCache.set(book.title, tex);
        }
        const cover = mat(color);
        const spine = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.7,
          emissive: 0x000000,
        });
        mesh = new THREE.Mesh(geo, [cover, cover, mat(0xf3e5c3), cover, spine, cover]);
        mesh.userData.book = book;
        realMeshes.set(book.title, mesh);
      } else {
        mesh = new THREE.Mesh(geo, mat(new THREE.Color(color).multiplyScalar(0.75).getHex()));
      }
      mesh.position.copy(slot.pos);
      mesh.position.y = slot.rowY + h / 2;
      mesh.rotation.y = slot.rotY;
      bookGroup.add(mesh);
    });
  };

  const focusBook = (title: string) => {
    const mesh = realMeshes.get(title);
    if (!mesh) return;
    highlightTitle = title;
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(mesh.rotation);
    player.copy(mesh.position).addScaledVector(dir, 2.3);
    player.y = 1.65;
    player.x = THREE.MathUtils.clamp(player.x, -12, 12);
    player.z = THREE.MathUtils.clamp(player.z, -9.2, 9.2);
    const look = mesh.position.clone().sub(player);
    yaw = Math.atan2(-look.x, -look.z);
    pitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
  };

  // Controls
  const keys = new Set<string>();
  const joystick = { x: 0, y: 0 };
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (down) keys.add(k);
    else keys.delete(k);
  };
  const kd = onKey(true);
  const ku = onKey(false);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);

  const raycaster = new THREE.Raycaster();
  const pickAt = (clientX: number, clientY: number): Book | null => {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...realMeshes.values()], false);
    return hits.length ? (hits[0].object.userData.book as Book) : null;
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let downT = 0;
  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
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
      const book = pickAt(e.clientX, e.clientY);
      cb.onHover(book ? book.title : null);
      canvas.style.cursor = book ? "pointer" : "grab";
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved < 7 && performance.now() - downT < 400) {
      const book = pickAt(e.clientX, e.clientY);
      if (book) {
        highlightTitle = book.title;
        cb.onPick(book);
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
      const speed = 3.4 * Math.min(len, 1);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const dx = ((-sin * fwd + cos * strafe) / Math.max(len, 1)) * speed * dt;
      const dz = ((-cos * fwd - sin * strafe) / Math.max(len, 1)) * speed * dt;
      const tryMove = (nx: number, nz: number) => {
        const p = new THREE.Vector3(nx, 1, nz);
        for (const box of colliders) {
          const expanded = box.clone().expandByScalar(0.42);
          if (expanded.containsPoint(p)) return false;
        }
        player.x = nx;
        player.z = nz;
        return true;
      };
      const nx = THREE.MathUtils.clamp(player.x + dx, -12.1, 12.1);
      const nz = THREE.MathUtils.clamp(player.z + dz, -9.2, 9.2);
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

    for (const [title, mesh] of realMeshes) {
      const spine = (mesh.material as THREE.MeshStandardMaterial[])[4];
      if (title === highlightTitle) {
        const glow = 0.35 + Math.sin(t * 4) * 0.2;
        spine.emissive.setRGB(glow, glow * 0.75, glow * 0.2);
      } else if (spine.emissive.r !== 0) {
        spine.emissive.setRGB(0, 0, 0);
      }
    }

    renderer.render(scene, camera);
  };
  animate();

  return {
    setHall,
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
