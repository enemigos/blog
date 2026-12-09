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

const spliceOutline: PlanPoint[] = [
  [-0.56, -0.43], [0.56, -0.43], [0.51, -0.15], [0.30, 0.16],
  [0.23, 0.46], [-0.23, 0.46], [-0.30, 0.16], [-0.51, -0.15],
];

function makeEntranceSign() {
  const width = 1.17;
  const height = 0.48;
  const thickness = 0.027;
  const outline: PlanPoint[] = [
    [-0.50, 0.32], [-0.43, 0.50], [0.43, 0.50], [0.50, 0.32],
    [0.50, -0.32], [0.43, -0.50], [-0.43, -0.50], [-0.50, -0.32],
  ];
  const profile = new Shape(outline.map(([x, y]) => new Vector2(x * width, y * height)));
  const sign = new Group();
  sign.position.set(outerPortalInset - 0.30, springHeight - 0.37, trussOffset + 0.21);
  sign.rotation.y = -Math.PI / 2;
  sign.add(new Mesh(
    new ExtrudeGeometry(profile, { depth: thickness, bevelEnabled: false }),
    new MeshStandardMaterial({ color: "#1c1c1a", roughness: 0.8 }),
  ));

  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 320;
  const paint = canvas.getContext("2d");
  if (!paint) return sign;

  paint.fillStyle = "#171716";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.strokeStyle = "#f4f2e9";
  paint.lineWidth = 5;
  paint.beginPath();
  outline.forEach(([x, y], i) => {
    const px = (0.5 + x * 0.95) * canvas.width;
    const py = (0.5 - y * 0.90) * canvas.height;
    if (i === 0) paint.moveTo(px, py);
    else paint.lineTo(px, py);
  });
  paint.closePath();
  paint.stroke();

  paint.fillStyle = "#fffdf7";
  paint.textAlign = "center";
  paint.textBaseline = "middle";
  paint.font = "bold 106px Arial, sans-serif";
  paint.fillText("AVISO", canvas.width / 2, 86);
  paint.font = "bold 55px Arial, sans-serif";
  paint.fillText("SE PROHIBE ESTRICTAMENTE", canvas.width / 2, 176, canvas.width - 78);
  paint.fillText("PASAR POR EL PUENTE", canvas.width / 2, 246, canvas.width - 78);

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const face = new ShapeGeometry(profile);
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  const lettering = new Mesh(face, new MeshBasicMaterial({ map }));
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
  const splicePlates: Object3D[] = [];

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

  const rivetRows = (
    from: PlanPoint, to: PlanPoint, face: number, rows: number[], spacing: number, size = 1,
  ) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    const count = Math.ceil(length / spacing);
    for (const offset of rows) {
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        rivet(
          [from[0] + t * dx - offset * dy / length, from[1] + t * dy + offset * dx / length, face],
          sideAxis, Math.sign(face), size,
        );
      }
    }
  };

  const connectionPlate = (x: number, y: number, z: number, inward: number, upper: boolean) => {
    const side = Math.sign(z);
    const plate = new Object3D();
    const endPost = inward !== 0;
    const center = x + inward * 0.205;
    const width = endPost ? 0.85 : 1;
    const face = z + side * (endPost ? 0.336 : 0.269);
    plate.position.set(center, y, face);
    plate.rotation.set(0, side > 0 ? 0 : Math.PI, upper ? Math.PI : 0);
    plate.scale.x = width;
    plate.updateMatrix();
    splicePlates.push(plate);

    const rows = [7, 7, 5, 5, 3, 3];
    for (const [row, count] of rows.entries()) {
      const height = -0.34 + row * 0.13;
      const stagger = row % 2 === 0 ? -0.025 : 0.025;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.135 + stagger;
        rivet([center + offset * width, y + height * (upper ? -1 : 1), face + side * plateDepth], sideAxis, side);
      }
    }
  };

  const diagonal = (from: PlanPoint, to: PlanPoint, z: number) => {
    iBeam([...from, z], [...to, z], 0.26, 0.28);
    const side = Math.sign(z);
    const face = z + side * 0.154;
    beam("gusset", [...from, face], [...to, face], 0.29, 0.034);
    rivetRows(from, to, face + side * 0.017, [-0.082, 0.082], 0.23, 0.86);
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
    rivetRows([x, laceBottom], [x, laceTop], z + Math.sign(z) * 0.335, [-0.145, 0, 0.145], 0.16, 0.9);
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
      rivetRows([start, -0.47], [end, -0.47], z + side * 0.270, [0], 0.17, 0.86);

      nodes.forEach(({ x, y }, i) => {
        const inward = i === 0 ? 1 : i === spanPanels ? -1 : 0;
        latticePost(x, -0.02, y - 0.12, z, inward !== 0);
        connectionPlate(x, -0.015, z, inward, false);
        connectionPlate(x, y - 0.57, z, inward, true);

        if (i === 0) return;
        const previous = nodes[i - 1];
        const left = i <= (spanPanels + 1) / 2;
        const high = left ? { ...previous, y: previous.y - 0.18 } : { x, y: y - 0.18 };
        const low = left ? { x, y: 0.04 } : { x: previous.x, y: 0.04 };
        diagonal([high.x, high.y], [low.x, low.y], z);
        if (i === (spanPanels + 1) / 2) {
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
  const spliceProfile = new Shape(spliceOutline.map(([x, y]) => new Vector2(x, y)));
  batch(new ExtrudeGeometry(spliceProfile, { depth: plateDepth, bevelEnabled: false }), "gusset", splicePlates);
  batch(new SphereGeometry(0.056, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), "rivet", rivets);

  return model;
}
