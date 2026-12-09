import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SphereGeometry,
  Vector3,
} from "three";

type Point = [number, number, number];
type PlanPoint = [number, number];

export const curvedSpanLength = 61.5;
const straightSpanLength = 29.7;
const spans = [
  { length: curvedSpanLength, panels: 13, rise: 4.5 },
  { length: curvedSpanLength, panels: 13, rise: 4.5 },
  ...Array.from({ length: 10 }, () => ({ length: straightSpanLength, panels: 9, rise: 0 })),
];

export const bridgeLength = spans.reduce((length, span) => length + span.length, 0);

const trussOffset = 2.47;
const trackGauge = 1.676;
const springHeight = 3.1;
const boxAxis = new Vector3(1, 0, 0);

const finishes = {
  chord: "#825540",
  web: "#71503f",
  flange: "#8b6049",
  brace: "#6f5547",
  gusset: "#76513e",
  rivet: "#55443c",
  girder: "#4d4137",
  sleeper: "#7f6f5c",
  darkSleeper: "#665849",
  rail: "#494846",
  railHead: "#86827c",
};

type Finish = keyof typeof finishes;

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

  const connectionPlate = (x: number, y: number, z: number, wide: boolean) => {
    const width = wide ? 0.82 : 0.49;
    const outer = Math.sign(z);
    const face = z + outer * (wide ? 0.239 : 0.158);
    box("gusset", [x, y, face], [width, 0.44, 0.055]);
    for (const dx of [-width * 0.31, 0, width * 0.31]) {
      for (const dy of [-0.136, 0.136]) {
        const rivet = new Object3D();
        rivet.position.set(x + dx, y + dy, face + outer * 0.033);
        rivet.updateMatrix();
        rivets.push(rivet);
      }
    }
  };

  const latticePost = (x: number, bottom: number, top: number, z: number, endPost: boolean) => {
    const width = endPost ? 0.205 : 0.132;
    const depth = endPost ? 0.43 : 0.28;
    for (const edge of [-width, width]) {
      beam("web", [x, bottom, z + edge], [x, top, z + edge], depth, 0.10);
    }
    const panels = Math.ceil((top - bottom) / 0.55);
    for (let panel = 0; panel < panels; panel++) {
      const y = bottom + (panel * (top - bottom)) / panels;
      const nextY = bottom + ((panel + 1) * (top - bottom)) / panels;
      const edge = panel % 2 === 0 ? width : -width;
      beam("brace", [x, y, z + edge], [x, nextY, z - edge], 0.075);
    }
  };

  const pier = makePier();
  const support = (x: number) => {
    const shaft = pier.clone();
    shaft.position.set(x, -0.87, 0);
    model.add(shaft);
    for (const z of [-trussOffset, trussOffset]) {
      box("girder", [x, -0.72, z], [1.39, 0.3, 0.83]);
    }
  };

  let joint = 0;
  support(joint);
  for (const { length, panels, rise } of spans) {
    const start = joint + 0.24;
    const end = joint + length - 0.24;
    const curved = rise > 0;
    const topAt = (fraction: number) => springHeight + rise * 4 * fraction * (1 - fraction);
    const nodes = Array.from({ length: panels + 1 }, (_, i) => ({
      x: start + ((end - start) * i) / panels,
      y: topAt(i / panels),
    }));

    const profile = new Shape();
    const curveSteps = curved ? 48 : 1;
    profile.moveTo(start, topAt(0));
    for (let i = 1; i <= curveSteps; i++) {
      profile.lineTo(start + ((end - start) * i) / curveSteps, topAt(i / curveSteps));
    }
    for (let i = curveSteps; i >= 0; i--) {
      profile.lineTo(start + ((end - start) * i) / curveSteps, topAt(i / curveSteps) - (curved ? 0.34 : 0.25));
    }
    profile.closePath();
    const chordWidth = curved ? 0.52 : 0.38;
    const topChord = new ExtrudeGeometry(profile, { depth: chordWidth, bevelEnabled: false });

    for (const z of [-trussOffset, trussOffset]) {
      const chord = new Mesh(topChord, materials.get("chord"));
      chord.position.z = z - chordWidth / 2;
      model.add(chord);
      iBeam([start, -0.24, z], [end, -0.24, z], 0.64, curved ? 0.53 : 0.39);

      nodes.forEach(({ x, y }, i) => {
        const endPost = i === 0 || i === panels;
        if (curved) latticePost(x, -0.02, y - 0.12, z, endPost);
        else iBeam([x, -0.02, z], [x, y - 0.12, z], endPost ? 0.25 : 0.17, 0.24);

        connectionPlate(x, 0.06, z, curved);

        if (i === 0) return;
        const previous = nodes[i - 1];
        const left = i <= (panels + 1) / 2;
        const depth = curved ? 0.26 : 0.18;
        const width = curved ? 0.28 : 0.22;
        const high = left ? { ...previous, y: previous.y - 0.18 } : { x, y: y - 0.18 };
        const low = left ? { x, y: 0.04 } : { x: previous.x, y: 0.04 };
        iBeam([high.x, high.y, z], [low.x, low.y, z], depth, width);
        if (i === (panels + 1) / 2) {
          iBeam([previous.x, 0.04, z + 0.055], [x, y - 0.18, z + 0.055], depth, width);
        }
      });
    }

    nodes.forEach(({ x, y }, i) => {
      const underside = -0.48;
      iBeam([x, -0.19, -trussOffset], [x, -0.19, trussOffset], 0.64, 0.28);
      if (curved) beam("brace", [x, y - 0.34, -trussOffset], [x, y - 0.34, trussOffset], 0.18, 0.21);
      if (i === 0) return;
      const previous = nodes[i - 1];
      for (const z of [-trussOffset, trussOffset]) {
        beam("brace", [previous.x, underside, z], [x, underside, -z], 0.12);
        if (curved) {
          beam("brace", [previous.x, previous.y - 0.37, z], [x, y - 0.37, -z], 0.12);
        }
      }
    });

    joint += length;
    support(joint);
  }

  for (const side of [-1, 1]) {
    const z = side * trackGauge / 2;
    box("girder", [bridgeLength / 2, -0.18, z], [bridgeLength, 0.56, 0.26]);
    box("rail", [bridgeLength / 2, 0.33, z], [bridgeLength, 0.16, 0.073]);
    box("railHead", [bridgeLength / 2, 0.396, z], [bridgeLength, 0.045, 0.082]);
  }

  const sleeperCount = Math.floor(bridgeLength / 0.57);
  for (let i = 0; i < sleeperCount; i++) {
    const x = ((i + 0.5) * bridgeLength) / sleeperCount;
    box(i % 5 < 2 ? "darkSleeper" : "sleeper", [x, 0.13, 0], [0.245, 0.22, 2.71]);
  }

  const batch = (geometry: BufferGeometry, finish: Finish, transforms: Object3D[]) => {
    const instances = new InstancedMesh(geometry, materials.get(finish), transforms.length);
    transforms.forEach(({ matrix }, i) => instances.setMatrixAt(i, matrix));
    model.add(instances);
  };

  const unitBox = new BoxGeometry(1, 1, 1);
  for (const [finish, transforms] of blocks) batch(unitBox, finish, transforms);
  batch(new SphereGeometry(0.045, 5, 3), "rivet", rivets);

  return model;
}
