import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  Vector3,
} from "three";

type Point = [number, number, number];

const finishes = {
  riverbed: "#48726c",
  stone: "#aca190",
  capstone: "#c3b6a0",
  footing: "#8c8870",
  steel: "#9d5135",
  brace: "#87452f",
  plate: "#b7704b",
  deck: "#664533",
  tie: "#715841",
  weatheredTie: "#877257",
  rail: "#464c49",
  ripple: "#73a7a0",
  bark: "#786b48",
  willow: "#899a60",
  poplar: "#688253",
  shrub: "#526d48",
};

type Finish = keyof typeof finishes;

const halfLength = 15.2;
const halfWidth = 5.8;
const deckHeight = 3;
const trussSides = [-0.84, 0.84];
const bankRows = [0, 0.22, 0.52, 0.77, 1];
const bankDepths = [-halfWidth, -4.5, -3.2, -1.9, -0.65, 0.65, 1.9, 3.2, 4.5, halfWidth];

const spanSegments = (start: number, end: number, panels: number) =>
  Array.from({ length: panels + 1 }, (_, panel) => start + ((end - start) * panel) / panels);

const bankPoint = (side: number, row: number, z: number): Point => {
  const shore = 7.8 + 0.9 * Math.sin(z * 0.46 + side) + 0.42 * Math.cos(z * 0.9 - side);
  return [
    side * (shore + row * (halfLength - shore)),
    0.07 + 2.79 * row ** 1.16 + 0.17 * Math.sin(z + side) * Math.sin(Math.PI * row),
    z,
  ];
};

function makeBank(side: number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const turf = ["#839261", "#909b69", "#7c8c5a", "#9ca575", "#879766"];

  const triangle = (a: Point, b: Point, c: Point, hex: string) => {
    const { r, g, b: blue } = new Color(hex);
    positions.push(...a, ...b, ...c);
    colors.push(r, g, blue, r, g, blue, r, g, blue);
  };

  const earthWall = (a: Point, b: Point) => {
    const lower = (point: Point, height: number): Point => [point[0], height, point[2]];
    const seam = (point: Point) => lower(point, point[1] * 0.55);
    const foot = (point: Point) => lower(point, 0.045);
    triangle(a, b, seam(a), "#a89270");
    triangle(b, seam(b), seam(a), "#a89270");
    triangle(seam(a), seam(b), foot(a), "#8b775b");
    triangle(seam(b), foot(b), foot(a), "#8b775b");
  };

  for (let row = 0; row < bankRows.length - 1; row++) {
    const inner = bankRows[row];
    const outer = bankRows[row + 1];

    for (let i = 0; i < bankDepths.length - 1; i++) {
      const near = bankDepths[i];
      const far = bankDepths[i + 1];
      const a = bankPoint(side, inner, near);
      const b = bankPoint(side, outer, near);
      const c = bankPoint(side, outer, far);
      const d = bankPoint(side, inner, far);
      triangle(a, b, d, turf[(row * 2 + i * 3) % turf.length]);
      triangle(b, c, d, turf[(row + i * 2 + 1) % turf.length]);

      if (i === 0) earthWall(b, a);
      if (i === bankDepths.length - 2) earthWall(d, c);
      if (row === bankRows.length - 2) earthWall(c, b);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createRailwayBridge() {
  const model = new Group();
  const materials = new Map(
    Object.entries(finishes).map(([name, color]) => [
      name,
      new MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }),
    ]),
  );
  const blocks = new Map<Finish, Object3D[]>();
  const unitBox = new BoxGeometry(1, 1, 1);
  const boxAxis = new Vector3(1, 0, 0);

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

  const beam = (finish: Finish, from: Point, to: Point, height: number, width = height) => {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const along = b.clone().sub(a);
    const transform = new Object3D();
    transform.position.copy(a).lerp(b, 0.5);
    transform.quaternion.setFromUnitVectors(boxAxis, along.clone().normalize());
    transform.scale.set(along.length(), height, width);
    addBlock(finish, transform);
  };

  const solid = (geometry: BufferGeometry, finish: Finish) => {
    const mesh = new Mesh(geometry, materials.get(finish));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  };

  const water = new PlaneGeometry(halfLength * 2, halfWidth * 2, 24, 12);
  water.rotateX(-Math.PI / 2);
  const surfaceColors = [];
  const deepWater = new Color("#4d8b85");
  const paleWater = new Color("#73a59a");
  const vertices = water.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const color = deepWater.clone().lerp(paleWater, 0.36 + 0.12 * Math.cos(vertices.getX(i) * 0.38 + vertices.getZ(i) * 0.32));
    surfaceColors.push(color.r, color.g, color.b);
  }
  water.setAttribute("color", new Float32BufferAttribute(surfaceColors, 3));
  const river = new Mesh(water, new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  river.position.y = 0.06;
  river.receiveShadow = true;
  model.add(river);

  box("riverbed", [0, -0.41, 0], [halfLength * 2, 0.91, halfWidth * 2]);
  for (let i = 0; i < 38; i++) {
    const x = ((i * 2.373) % 14.6) - 7.3;
    const z = ((i * 1.621) % 10.9) - 5.45;
    if (Math.abs(x) < 1.1 && Math.abs(z) < 1.6) continue;
    box("ripple", [x, 0.065, z], [0.25 + ((i * 0.29) % 1.35), 0.011, 0.028]);
  }

  const bankMaterial = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 1 });
  for (const side of [-1, 1]) {
    const bank = new Mesh(makeBank(side), bankMaterial);
    bank.castShadow = true;
    bank.receiveShadow = true;
    model.add(bank);
  }

  const pier = new CylinderGeometry(1, 1.27, 2.75, 4, 1, false, Math.PI / 4);
  for (const x of [-10.4, 0, 10.4]) {
    const shaft = solid(pier, "stone");
    shaft.position.set(x, 1.35, 0);
    shaft.scale.set(0.62, 1, 1.3);
    box("footing", [x, 0.18, 0], [1.18, 0.16, 2.42]);
    box("capstone", [x, 2.74, 0], [1.25, 0.22, 2.18]);
    box("deck", [x, 2.89, 0], [0.65, 0.08, 1.82]);
  }

  for (const [start, end] of [[-10.4, -0.12], [0.12, 10.4]]) {
    const arch = (x: number) => {
      const span = (x - start) / (end - start);
      return 4.35 + 1.84 * 4 * span * (1 - span);
    };
    const contour = spanSegments(start, end, 32);
    const profile = new Shape();
    profile.moveTo(start, arch(start));
    contour.slice(1).forEach((x) => profile.lineTo(x, arch(x)));
    for (const x of [...contour].reverse()) profile.lineTo(x, arch(x) - 0.18);
    profile.closePath();

    const chord = new ExtrudeGeometry(profile, { depth: 0.18, bevelEnabled: false });
    const panels = spanSegments(start, end, 8);

    for (const z of trussSides) {
      solid(chord, "steel").position.z = z - 0.09;
      panels.forEach((x, panel) => {
        const upper: Point = [x, arch(x) - 0.12, z];
        const lower: Point = [x, deckHeight, z];
        beam("steel", lower, upper, 0.115, 0.135);
        box("plate", [x, deckHeight + 0.035, z * 1.11], [0.27, 0.16, 0.048]);

        if (panel === 0) return;
        const previousX = panels[panel - 1];
        const outerHigh = panel <= 4;
        beam(
          "brace",
          [previousX, outerHigh ? arch(previousX) - 0.14 : deckHeight, z],
          outerHigh ? lower : upper,
          0.095,
          0.105,
        );
      });
    }

    panels.forEach((x, panel) => {
      const y = arch(x) - 0.15;
      beam("brace", [x, y, -0.84], [x, y, 0.84], 0.09);
      if (panel > 0) {
        const previousX = panels[panel - 1];
        const side = panel % 2 === 0 ? -0.84 : 0.84;
        beam("plate", [previousX, arch(previousX) - 0.16, -side], [x, y, side], 0.063);
      }
    });
  }

  for (const z of trussSides) {
    box("steel", [0, deckHeight, z], [28.1, 0.23, 0.18]);
    box("plate", [0, deckHeight + 0.10, z], [28.1, 0.05, 0.22]);

    for (const side of [-1, 1]) {
      const approach = spanSegments(10.4, 14.05, 5).map((x) => side * x);
      beam("steel", [approach[0], 3.57, z], [approach[5], 3.57, z], 0.12, 0.13);
      approach.forEach((x, i) => {
        beam("brace", [x, deckHeight, z], [x, 3.57, z], 0.083);
        if (i > 0) beam("steel", [approach[i - 1], i % 2 ? deckHeight : 3.57, z], [x, i % 2 ? 3.57 : deckHeight, z], 0.067);
      });
    }
  }

  for (const [i, x] of spanSegments(-15.05, 15.05, 108).entries()) {
    box(i % 4 === 0 ? "weatheredTie" : "tie", [x, 3.147, 0], [0.145, 0.11, 1.48]);
    if (i % 4 === 0 && Math.abs(x) < 14.05) box("deck", [x, 2.94, 0], [0.14, 0.14, 1.77]);
  }

  for (const side of [-1, 1]) {
    box("deck", [0, 3.047, side * 0.39], [30.35, 0.12, 0.13]);
    box("rail", [0, 3.237, side * 0.36], [30.35, 0.10, 0.075]);
    box("rail", [0, 3.275, side * 0.36], [30.35, 0.028, 0.104]);
  }

  const treeCrown = new IcosahedronGeometry(1, 1);
  const trees = [
    [-1, 0.55, -3.65, 2.6, "poplar"],
    [-1, 0.78, -3.35, 2.15, "poplar"],
    [-1, 0.38, -2.95, 1.55, "willow"],
    [-1, 0.62, 3.65, 2.2, "willow"],
    [-1, 0.37, 4.05, 1.1, "shrub"],
    [-1, 0.82, 2.2, 1.35, "shrub"],
    [1, 0.5, -3.4, 2.35, "willow"],
    [1, 0.73, -2.25, 1.67, "shrub"],
    [1, 0.36, -4.48, 1.45, "willow"],
    [1, 0.62, 3.53, 2.55, "poplar"],
    [1, 0.82, 4.16, 2.05, "poplar"],
    [1, 0.45, 4.60, 1.3, "shrub"],
  ] as const;

  for (const [side, row, z, height, color] of trees) {
    const [x, y] = bankPoint(side, row, z);
    const trunkWidth = height * 0.065;
    box("bark", [x, y + height * 0.26, z], [trunkWidth, height * 0.75, trunkWidth]);
    const crown = solid(treeCrown, color);
    crown.position.set(x, y + height * 0.63, z);
    crown.rotation.y = z;
    crown.scale.set(height * (color === "poplar" ? 0.17 : 0.33), height * 0.4, height * (color === "poplar" ? 0.19 : 0.31));
  }

  for (const [finish, transforms] of blocks) {
    const batch = new InstancedMesh(unitBox, materials.get(finish), transforms.length);
    transforms.forEach(({ matrix }, i) => batch.setMatrixAt(i, matrix));
    batch.castShadow = finish !== "ripple";
    batch.receiveShadow = true;
    model.add(batch);
  }

  return model;
}
