import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";

type Point = [number, number, number];
type PlanPoint = [number, number];

const spanLength = 61.5;
const spanPanels = 13;
const archRise = 4.5;
const jointInset = 0.33;
const outerPortalInset = 1.2;
export const bridgeLength = spanLength * 2;

const trussOffset = 2.47;
const trussSides = [-trussOffset, trussOffset];
const roofRails = [-trussOffset, -trussOffset / 3, trussOffset / 3, trussOffset];
const trackGauge = 1.676;
const springHeight = 3.1;
const boxAxis = new Vector3(1, 0, 0);
const upAxis = new Vector3(0, 1, 0);
const sideAxis = new Vector3(0, 0, 1);
const plateDepth = 0.048;

const finishes = {
  chord: "#825540",
  web: "#71503f",
  flange: "#8b6049",
  brace: "#6f5547",
  gusset: "#76513e",
  rivet: "#654b3e",
  girder: "#4d4137",
  sleeper: "#7f6f5c",
  darkSleeper: "#665849",
  rail: "#494846",
  railHead: "#86827c",
};

type Finish = keyof typeof finishes;

const plates = {
  knee: [
    [-0.32, -0.43], [0.97, -0.43], [0.96, -0.16], [0.73, 0.36],
    [0.34, 0.46], [0.27, 0.74], [-0.22, 0.74], [-0.34, 0.21],
  ],
  crown: [
    [-0.30, 0.17], [0.66, 0.17], [0.58, -0.10], [0.29, -0.36],
    [0.10, -0.43], [-0.22, -0.43], [-0.28, -0.22],
  ],
  rosette: [
    [-0.18, -0.23], [0.18, -0.23], [0.29, -0.13], [0.29, 0.10],
    [0.16, 0.23], [-0.16, 0.23], [-0.29, 0.10], [-0.29, -0.13],
  ],
  portal: [
    [-0.28, -0.46], [0.74, -0.46], [0.65, -0.19], [0.44, 0.16],
    [0.30, 0.52], [0.30, 1.95], [0.83, 2.30], [0.83, 2.65],
    [0.32, 2.93], [-0.28, 2.93],
  ],
} satisfies Record<string, PlanPoint[]>;

type Plate = keyof typeof plates;

const signLetters = {
  A: [7, "M0 10 3.5 0 7 10M1.4 6.3h4.2"],
  B: [6.4, "M0 10V0h3.5Q6 0 6 2.5T3.5 5H0m3.9 0q2.5 0 2.5 2.5T3.9 10H0"],
  C: [6, "M6 0H2Q0 0 0 2v6q0 2 2 2h4"],
  E: [5.7, "M5.7 0H0v10h5.7M0 4.9h4.8"],
  H: [6.4, "M0 0v10M6.4 0v10M0 5h6.4"],
  I: [0, "M0 0v10"],
  L: [5.2, "M0 0v10h5.2"],
  M: [8, "M0 10V0l4 6 4-6v10"],
  N: [6.6, "M0 10V0l6.6 10V0"],
  O: [7, "M2 0h3q2 0 2 2v6q0 2-2 2H2q-2 0-2-2V2q0-2 2-2Z"],
  P: [6, "M0 10V0h3.8Q6 0 6 2.5T3.8 5H0"],
  R: [6.4, "M0 10V0h3.9Q6 0 6 2.5T3.9 5H0m3.2 0 3.2 5"],
  S: [6.6, "M6.4 0H2Q0 0 0 2.5T2 5h2.6q2 0 2 2.5t-2 2.5H0.2"],
  T: [6.7, "M0 0h6.7M3.35 0v10"],
  U: [6.5, "M0 0v7.5Q0 10 2.5 10H4q2.5 0 2.5-2.5V0"],
  V: [7, "M0 0l3.5 10L7 0"],
  " ": [3.7, ""],
} as const;

function makeEntranceSign() {
  const width = 1.38;
  const height = 0.54;
  const thickness = 0.036;
  const faceWidth = 256;
  const faceHeight = 100;
  const profile = new Shape();
  profile.moveTo(19, faceHeight);
  profile.lineTo(faceWidth - 19, faceHeight);
  profile.quadraticCurveTo(faceWidth - 15, faceHeight - 15, faceWidth, faceHeight - 19);
  profile.lineTo(faceWidth, 19);
  profile.quadraticCurveTo(faceWidth - 15, 15, faceWidth - 19, 0);
  profile.lineTo(19, 0);
  profile.quadraticCurveTo(15, 15, 0, 19);
  profile.lineTo(0, faceHeight - 19);
  profile.quadraticCurveTo(15, faceHeight - 15, 19, faceHeight);
  profile.closePath();

  const fitPlaque = (geometry: BufferGeometry) => geometry
    .translate(-faceWidth / 2, -faceHeight / 2, 0)
    .scale(width / faceWidth, height / faceHeight, 1);

  const sign = new Group();
  sign.position.set(outerPortalInset - 0.29, springHeight - 0.37, trussOffset + 0.34);
  sign.rotation.y = -Math.PI / 2;
  sign.add(new Mesh(
    fitPlaque(new ExtrudeGeometry(profile, { depth: thickness, bevelEnabled: false })),
    new MeshStandardMaterial({ color: "#292720", roughness: 0.94 }),
  ));

  const canvas = document.createElement("canvas");
  const pixelScale = 4;
  canvas.width = faceWidth * pixelScale;
  canvas.height = faceHeight * pixelScale;
  const paint = canvas.getContext("2d");
  if (!paint) return sign;

  paint.scale(pixelScale, pixelScale);
  const enamel = paint.createLinearGradient(15, 0, faceWidth - 20, faceHeight);
  enamel.addColorStop(0, "#363327");
  enamel.addColorStop(0.52, "#292e2a");
  enamel.addColorStop(1, "#302d24");
  paint.fillStyle = enamel;
  paint.fillRect(0, 0, faceWidth, faceHeight);

  paint.strokeStyle = "#e8c77c";
  paint.lineWidth = 2.8;
  paint.lineJoin = "round";
  paint.beginPath();
  profile.getPoints(16).forEach(({ x, y }, i) => {
    const inset = 2.3;
    const px = inset + x * (1 - 2 * inset / faceWidth);
    const py = inset + (faceHeight - y) * (1 - 2 * inset / faceHeight);
    if (i === 0) paint.moveTo(px, py);
    else paint.lineTo(px, py);
  });
  paint.closePath();
  paint.stroke();

  const paintLine = (line: string, top: number, lineWidth: number, capHeight: number, spacing: number) => {
    const letters = [...line].map((letter) => signLetters[letter as keyof typeof signLetters]);
    const advance = letters.reduce((sum, [letterWidth]) => sum + letterWidth + spacing, -spacing);
    paint.save();
    paint.translate((faceWidth - lineWidth) / 2, top);
    paint.scale(lineWidth / advance, capHeight / 10);
    paint.strokeStyle = "#e4c47a";
    paint.lineWidth = 1.55;
    paint.lineCap = "round";
    for (const [letterWidth, strokes] of letters) {
      if (strokes) paint.stroke(new Path2D(strokes));
      paint.translate(letterWidth + spacing, 0);
    }
    paint.restore();
  };

  paintLine("AVISO", 10, 98, 20, 3);
  paintLine("SE PROHIBE ESTRICTAMENTE", 43, 236, 15, 1.8);
  paintLine("PASAR POR EL PUENTE", 73, 204, 16, 2.3);

  for (const center of [48, faceWidth - 48]) {
    paint.beginPath();
    for (let point = 0; point < 10; point++) {
      const angle = point * Math.PI / 5 - Math.PI / 2;
      const radius = point % 2 === 0 ? 8.7 : 3.8;
      const x = center + Math.cos(angle) * radius;
      const y = 21 + Math.sin(angle) * radius;
      if (point === 0) paint.moveTo(x, y);
      else paint.lineTo(x, y);
    }
    paint.closePath();
    paint.lineWidth = 2.5;
    paint.stroke();
  }

  for (const [x, y, radius] of [[23, 16, 2.7], [19, 82, 2.3], [107, 36, 2.6], [104, 93, 2.1]]) {
    const blemish = paint.createRadialGradient(x, y, 0, x, y, radius);
    blemish.addColorStop(0, "#e2bf73");
    blemish.addColorStop(1, "#a17c3400");
    paint.fillStyle = blemish;
    paint.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (let i = 1; i <= 1350; i++) {
    const x = (i * 91.771) % faceWidth;
    const y = (i * i * 0.913 + i * 67.37) % faceHeight;
    paint.fillStyle = i % 5 === 0 ? "#b4955d33" : "#1c1a1666";
    paint.fillRect(x, y, 0.28 + (i % 9) * 0.11, 0.35 + (i % 5) * 0.12);
  }

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const face = new ShapeGeometry(profile);
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / faceWidth, position.getY(i) / faceHeight);
  }
  const lettering = new Mesh(fitPlaque(face), new MeshBasicMaterial({ map }));
  lettering.position.z = thickness + 0.001;
  sign.add(lettering);
  return sign;
}

const pierOutline: PlanPoint[] = [
  [-1.19, -2.76],
  [-0.88, -3.27],
  [0.88, -3.27],
  [1.19, -2.76],
  [1.19, 2.76],
  [0.88, 3.27],
  [-0.88, 3.27],
  [-1.19, 2.76],
];

function makePier() {
  const positions: number[] = [];
  const colors: number[] = [];

  const triangle = (a: Point, b: Point, c: Point, shade: Color) => {
    positions.push(...a, ...b, ...c);
    colors.push(shade.r, shade.g, shade.b, shade.r, shade.g, shade.b, shade.r, shade.g, shade.b);
  };

  const alongFace = (edge: number, fraction: number, height: number, expansion: number): Point => {
    const a = pierOutline[edge];
    const b = pierOutline[(edge + 1) % pierOutline.length];
    const size = 1 - height * 0.0135 + expansion;
    return [(a[0] + (b[0] - a[0]) * fraction) * size, height, (a[1] + (b[1] - a[1]) * fraction) * size];
  };

  const face = (edge: number, left: number, right: number, bottom: number, top: number, expansion: number, shade: Color) => {
    const a = alongFace(edge, left, bottom, expansion);
    const b = alongFace(edge, right, bottom, expansion);
    const c = alongFace(edge, right, top, expansion);
    const d = alongFace(edge, left, top, expansion);
    triangle(a, d, b, shade);
    triangle(b, d, c, shade);
  };

  const mortar = new Color("#81776b");
  const stone = ["#8c8678", "#99907e", "#aaa18e", "#918776", "#a19886"].map((shade) => new Color(shade));
  const cap = new Color("#aca08d");
  const rows = 21;
  const height = 8.9;

  for (let edge = 0; edge < pierOutline.length; edge++) {
    const a = pierOutline[edge];
    const b = pierOutline[(edge + 1) % pierOutline.length];
    const columns = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.72);
    face(edge, 0, 1, -height, -0.3, 0, mortar);
    face(edge, 0, 1, -0.44, 0, 0.085, cap);
    triangle([0, 0, 0], alongFace(edge, 1, 0, 0.085), alongFace(edge, 0, 0, 0.085), cap);
    triangle([0, -0.44, 0], alongFace(edge, 0, -0.44, 0.085), alongFace(edge, 1, -0.44, 0.085), cap);
    triangle([0, -height, 0], alongFace(edge, 0, -height, 0), alongFace(edge, 1, -height, 0), mortar);
    for (let row = 0; row < rows; row++) {
      const bottom = -height + (row * (height - 0.44)) / rows;
      const top = -height + ((row + 1) * (height - 0.44)) / rows;
      const stagger = row % 2 === 0 ? 0 : 0.5;
      for (let column = -1; column < columns; column++) {
        const left = Math.max(0, (column + stagger + 0.035) / columns);
        const right = Math.min(1, (column + stagger + 0.965) / columns);
        if (right > left) face(edge, left, right, bottom + 0.014, top - 0.014, 0.006, stone[(edge * 2 + row * 3 + column + 1) % stone.length]);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

export function createRailwayBridge() {
  const model = new Group();
  const materials = new Map(Object.entries(finishes).map(([finish, color]) => [
    finish, new MeshStandardMaterial({ color, roughness: 0.92 }),
  ]));
  const blocks = new Map<Finish, Object3D[]>();
  const rivets: Object3D[] = [];
  const plateInstances = new Map<Plate, Object3D[]>();

  const addBlock = (finish: Finish, transform: Object3D) => {
    transform.updateMatrix();
    const instances = blocks.get(finish) ?? [];
    instances.push(transform);
    blocks.set(finish, instances);
  };

  const box = (finish: Finish, at: Point, size: Point) => {
    const transform = new Object3D();
    transform.position.set(...at);
    transform.scale.set(...size);
    addBlock(finish, transform);
  };

  const beamTransform = (from: Point, to: Point, depth: number, width: number) => {
    const start = new Vector3(...from);
    const axis = new Vector3(...to).sub(start);
    const transform = new Object3D();
    transform.position.copy(start).addScaledVector(axis, 0.5);
    transform.scale.set(axis.length(), depth, width);
    transform.quaternion.setFromUnitVectors(boxAxis, axis.normalize());
    return transform;
  };

  const beam = (finish: Finish, from: Point, to: Point, depth: number, width = depth) =>
    addBlock(finish, beamTransform(from, to, depth, width));

  const iBeam = (from: Point, to: Point, depth: number, width: number) => {
    const web = beamTransform(from, to, depth, width * 0.33);
    addBlock("web", web);
    for (const side of [-1, 1]) {
      const flange = web.clone();
      const offset = new Vector3(0, side * depth * 0.43, 0).applyQuaternion(web.quaternion);
      flange.position.add(offset);
      flange.scale.set(web.scale.x, depth * 0.14, width);
      addBlock("flange", flange);
    }
  };

  const rivet = (at: Point, axis: Vector3, direction = 1, size = 1) => {
    const transform = new Object3D();
    transform.position.set(...at);
    transform.quaternion.setFromUnitVectors(upAxis, axis.clone().multiplyScalar(direction));
    transform.scale.set(size, size * 0.56, size);
    transform.updateMatrix();
    rivets.push(transform);
  };

  const sideRivet = (x: number, y: number, face: number, size = 1) =>
    rivet([x, y, face], sideAxis, Math.sign(face), size);

  const rivetRows = (
    from: PlanPoint, to: PlanPoint, face: number, rows: number[], spacing: number, size = 1,
  ) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    const count = Math.ceil(length / spacing);
    for (const [row, offset] of rows.entries()) {
      const phase = rows.length === 1 ? 0.5 : row % 2 === 0 ? 0.25 : 0.75;
      for (let i = 0; i < count; i++) {
        const t = (i + phase) / count;
        sideRivet(from[0] + t * dx - offset * dy / length, from[1] + t * dy + offset * dx / length, face, size);
      }
    }
  };

  const sidePlate = (profile: Plate, x: number, y: number, z: number, offset: number, direction = 1) => {
    const side = Math.sign(z);
    const face = z + side * offset;
    const plate = new Object3D();
    plate.position.set(x, y, face - side * plateDepth / 2);
    plate.rotation.y = direction > 0 ? 0 : Math.PI;
    plate.updateMatrix();
    const instances = plateInstances.get(profile) ?? [];
    instances.push(plate);
    plateInstances.set(profile, instances);
    return face;
  };

  const rivetRosette = (x: number, z: number, offset: number) => {
    const y = -0.245;
    const face = sidePlate("rosette", x, y, z, offset);
    for (const [row, count] of [3, 4, 5, 4, 3].entries()) {
      for (let i = 0; i < count; i++) {
        sideRivet(x + (i - (count - 1) / 2) * 0.108, y + (row - 2) * 0.082, face);
      }
    }
  };

  const rivetKnee = (x: number, z: number, towardBrace: number) => {
    const face = sidePlate("knee", x, 0, z, 0.308, towardBrace);
    rivetRows([x - towardBrace * 0.04, -0.23], [x - towardBrace * 0.04, 0.66], face, [-0.11, 0.055], 0.117);
    rivetRows([x + towardBrace * 0.22, -0.27], [x + towardBrace * 0.65, 0.23], face, [-0.072, 0.072], 0.121);
    rivetRosette(x - towardBrace * 0.47, z, 0.35);
    rivetRosette(x + towardBrace * 0.84, z, 0.35);
  };

  const rivetCrown = (x: number, y: number, z: number, towardBrace: number) => {
    const center = y - 0.29;
    const face = sidePlate("crown", x, center, z, 0.289, towardBrace);
    rivetRows([x, center - 0.35], [x, center - 0.15], face, [-0.10, 0.04], 0.11, 0.8);
    rivetRows([x + towardBrace * 0.18, center - 0.25], [x + towardBrace * 0.49, center + 0.03], face, [-0.045, 0.045], 0.13, 0.8);
  };

  const rivetPortal = (x: number, z: number, inward: number) => {
    const face = sidePlate("portal", x, 0, z, 0.365, inward);
    for (let row = 0; row < 18; row++) {
      for (const across of [-0.195, -0.065, 0.065, 0.195]) {
        sideRivet(x + inward * across, 0.34 + row * 0.137 + across * 0.62, face, 0.94);
      }
    }
    rivetRows([x + inward * 0.04, -0.37], [x + inward * 0.35, 0.14], face, [-0.095, 0.055, 0.185], 0.119);
    rivetRows([x + inward * 0.38, 2.16], [x + inward * 0.69, 2.52], face, [-0.06, 0.075], 0.114);
    rivetRosette(x + inward * 0.64, z, 0.405);
  };

  const diagonal = (from: PlanPoint, to: PlanPoint, z: number, atPortal: boolean) => {
    iBeam([...from, z], [...to, z], 0.26, 0.28);
    const side = Math.sign(z);
    const face = z + side * 0.154;
    beam("gusset", [...from, face], [...to, face], atPortal ? 0.31 : 0.26, 0.034);
    rivetRows(from, to, face + side * 0.017, [-0.09, 0.09], atPortal ? 0.183 : 0.201, atPortal ? 0.94 : 0.68);
  };

  const lace = (panels: number, point: (progress: number, side: number) => Point, thickness: number) => {
    for (let i = 0; i < panels; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      beam("brace", point(i / panels, side), point((i + 1) / panels, -side), thickness);
    }
  };

  const latticePost = (x: number, bottom: number, top: number, z: number, endPost: boolean) => {
    const width = endPost ? 0.27 : 0.132;
    const depth = endPost ? 0.52 : 0.28;
    for (const edge of [-width, width]) {
      box("flange", [x, (bottom + top) / 2, z + edge], [depth, top - bottom, endPost ? 0.13 : 0.10]);
    }
    const laceBottom = endPost ? bottom + 0.24 : bottom;
    const laceTop = endPost ? top - 0.38 : top;
    const panels = Math.ceil((laceTop - laceBottom) / 0.49);
    for (const face of endPost ? [-1, 1] : [0]) {
      const faceX = x + face * (depth / 2 - 0.045);
      lace(
        panels,
        (progress, side) => [faceX, laceBottom + progress * (laceTop - laceBottom), z + side * width],
        endPost ? 0.10 : 0.075,
      );
    }

    if (!endPost) return;
    for (const [y, height] of [[bottom + 0.12, 0.24], [top - 0.19, 0.38]]) {
      box("gusset", [x, y, z], [depth + 0.06, height, width * 2 + 0.15]);
      for (const face of [-1, 1]) {
        for (const dz of [-0.22, 0.22]) {
          rivet([x + face * ((depth + 0.06) / 2), y, z + dz], boxAxis, face);
        }
      }
    }
  };

  const deckEnd = (x: number, inward: number) => {
    const inset = x + inward * 0.08;
    const next = x + inward * 1.65;
    iBeam([inset, -0.285, -trussOffset], [inset, -0.285, trussOffset], 0.54, 0.31);
    for (const z of trussSides) {
      iBeam([inset, -0.10, z], [next, -0.10, z], 0.89, 0.64);
      box("gusset", [inset, -0.10, z], [0.09, 0.89, 0.70]);
      for (const dz of [-0.21, 0.21]) {
        for (const y of [-0.4, -0.10, 0.20]) {
          rivet([inset - inward * 0.045, y, z + dz], boxAxis, -inward);
        }
        for (const offset of [0.32, 0.62, 0.92, 1.22, 1.52]) {
          rivet([x + inward * offset, 0.345, z + dz], upAxis);
        }
      }
    }
  };

  const pier = makePier();
  const support = (x: number) => {
    const shaft = pier.clone();
    shaft.position.set(x, -0.87, 0);
    model.add(shaft);
    for (const z of trussSides) {
      box("girder", [x, -0.72, z], [1.39, 0.3, 0.83]);
    }
  };

  [0, spanLength, bridgeLength].forEach(support);
  deckEnd(0, 1);
  deckEnd(bridgeLength, -1);
  model.add(makeEntranceSign());

  for (const spanStart of [0, spanLength]) {
    const start = spanStart + (spanStart === 0 ? outerPortalInset : jointInset);
    const end = spanStart + spanLength - (spanStart === 0 ? jointInset : outerPortalInset);
    const topAt = (fraction: number) => springHeight + archRise * 4 * fraction * (1 - fraction);
    const nodes = Array.from({ length: spanPanels + 1 }, (_, i) => ({
      x: start + ((end - start) * i) / spanPanels,
      y: topAt(i / spanPanels),
    }));

    const profile = new Shape();
    const curveSteps = 48;
    profile.moveTo(start, topAt(0));
    for (let i = 1; i <= curveSteps; i++) {
      profile.lineTo(start + ((end - start) * i) / curveSteps, topAt(i / curveSteps));
    }
    for (let i = curveSteps; i >= 0; i--) {
      profile.lineTo(start + ((end - start) * i) / curveSteps, topAt(i / curveSteps) - 0.34);
    }
    profile.closePath();
    const chordWidth = 0.52;
    const topChord = new ExtrudeGeometry(profile, { depth: chordWidth, bevelEnabled: false });

    for (const z of trussSides) {
      const chord = new Mesh(topChord, materials.get("chord"));
      chord.position.z = z - chordWidth / 2;
      model.add(chord);
      iBeam([start, -0.24, z], [end, -0.24, z], 0.64, 0.53);
      const side = Math.sign(z);
      box("web", [(start + end) / 2, -0.235, z + side * 0.243], [end - start, 0.55, 0.054]);
      rivetRows([start, -0.49], [end, -0.49], z + side * 0.270, [0], 0.112, 0.66);

      nodes.forEach(({ x, y }, i) => {
        const inward = i === 0 ? 1 : i === spanPanels ? -1 : 0;
        latticePost(x, -0.02, y - 0.12, z, inward !== 0);
        const midpoint = (spanPanels + 1) / 2;
        if (inward) {
          rivetPortal(x, z, inward);
        } else {
          rivetKnee(x, z, i <= midpoint ? -1 : 1);
          rivetCrown(x, y, z, i < midpoint ? 1 : -1);
        }

        if (i === 0) return;
        const previous = nodes[i - 1];
        const left = i <= midpoint;
        const high = left ? { ...previous, y: previous.y - 0.18 } : { x, y: y - 0.18 };
        const low = left ? { x, y: 0.04 } : { x: previous.x, y: 0.04 };
        diagonal([high.x, high.y], [low.x, low.y], z, i === 1 || i === spanPanels);
        if (i === midpoint) {
          iBeam([previous.x, 0.04, z + 0.055], [x, y - 0.18, z + 0.055], 0.26, 0.28);
        }
      });
    }

    nodes.forEach(({ x }, i) => {
      const underside = -0.48;
      iBeam([x, -0.19, -trussOffset], [x, -0.19, trussOffset], 0.64, 0.28);
      if (i === 0) return;
      const previous = nodes[i - 1];
      for (const z of trussSides) {
        beam("brace", [previous.x, underside, z], [x, underside, -z], 0.12);
      }
    });

    const roof = nodes.slice(1, -1);
    roof.forEach(({ x, y }, i) => {
      const upper = y - 0.22;
      const atEntrance = i === 0 || i === roof.length - 1;
      beam("flange", [x, upper, -trussOffset], [x, upper, trussOffset], 0.13, 0.19);
      if (atEntrance) {
        const lower = upper - 0.37;
        beam("flange", [x, lower, -trussOffset], [x, lower, trussOffset], 0.10, 0.15);
        lace(8, (progress, side) => [x, side > 0 ? upper : lower, (2 * progress - 1) * trussOffset], 0.085);
      }
      if (i === 0) return;
      const previous = roof[i - 1];
      const previousHeight = previous.y - 0.22;
      const midX = (previous.x + x) / 2;
      const midY = (previousHeight + upper) / 2;
      beam("brace", [midX, midY, -trussOffset], [midX, midY, trussOffset], 0.085);

      roofRails.forEach((z, j) => {
        if (j > 0 && j < roofRails.length - 1) beam("flange", [previous.x, previousHeight, z], [x, upper, z], 0.09);
        if (j === 0) return;
        const adjacent = roofRails[j - 1];
        for (const [near, far] of [[adjacent, z], [z, adjacent]]) {
          beam("brace", [previous.x, previousHeight, near], [midX, midY, far], 0.085);
          beam("brace", [midX, midY, near], [x, upper, far], 0.085);
        }
      });
    });
  }

  for (const side of [-1, 1]) {
    const z = side * trackGauge / 2;
    box("girder", [bridgeLength / 2, -0.18, z], [bridgeLength, 0.56, 0.26]);
    box("rail", [bridgeLength / 2, 0.33, z], [bridgeLength, 0.16, 0.073]);
    box("railHead", [bridgeLength / 2, 0.396, z], [bridgeLength, 0.045, 0.082]);
    box("rail", [bridgeLength / 2, 0.306, z - side * 0.22], [bridgeLength - 0.72, 0.13, 0.068]);
  }

  const sleeperCount = Math.floor(bridgeLength / 0.57);
  for (let i = 0; i < sleeperCount; i++) {
    const x = ((i + 0.5) * bridgeLength) / sleeperCount;
    box(i % 5 < 2 ? "darkSleeper" : "sleeper", [x, 0.13, 0], [0.245, 0.22, 4.32]);
  }

  const batch = (geometry: BufferGeometry, finish: Finish, transforms: Object3D[]) => {
    const instances = new InstancedMesh(geometry, materials.get(finish), transforms.length);
    transforms.forEach(({ matrix }, i) => instances.setMatrixAt(i, matrix));
    model.add(instances);
  };

  const unitBox = new BoxGeometry(1, 1, 1);
  for (const [finish, transforms] of blocks) batch(unitBox, finish, transforms);
  for (const [profile, transforms] of plateInstances) {
    const outline = new Shape(plates[profile].map(([x, y]) => new Vector2(x, y)));
    const geometry = new ExtrudeGeometry(outline, { depth: plateDepth, bevelEnabled: false });
    geometry.translate(0, 0, -plateDepth / 2);
    batch(geometry, "gusset", transforms);
  }
  batch(new SphereGeometry(0.044, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), "rivet", rivets);

  return model;
}
