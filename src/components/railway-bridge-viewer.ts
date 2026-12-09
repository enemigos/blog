import {
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { bridgeLength, createRailwayBridge } from "./railway-bridge-scene";

const cameraViews = {
  detail: {
    position: [-8, 10, 43],
    target: [bridgeLength / 4, -5, 0],
  },
  overview: {
    position: [bridgeLength / 2, 18, bridgeLength * 0.66],
    target: [bridgeLength / 2, -1.25, 0],
  },
} as const;

type BridgeView = keyof typeof cameraViews;

export function mountBridgeViewer(viewer: HTMLElement) {
  const viewport = viewer.querySelector<HTMLElement>("[data-viewport]");
  if (!viewport) return;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.25, 1150);
  camera.position.set(...cameraViews.detail.position);

  const daylight = new DirectionalLight("#fff5e7", 2.6);
  daylight.position.set(-24, 32, 18);
  const rimLight = new DirectionalLight("#dde9f0", 0.9);
  rimLight.position.set(18, 12, -24);
  scene.add(new HemisphereLight("#f9f5e9", "#8c9295", 1.7), daylight, rimLight, createRailwayBridge());

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...cameraViews.detail.target);
  controls.zoomToCursor = true;
  controls.minPolarAngle = Math.PI * 0.035;
  controls.maxPolarAngle = Math.PI * 0.68;
  controls.minDistance = 8;
  controls.maxDistance = 600;
  controls.update();
  controls.saveState();

  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  const resize = () => {
    const { clientWidth, clientHeight } = viewport;
    if (!clientWidth || !clientHeight) return;
    camera.aspect = clientWidth / clientHeight;
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(0.31, 0.87 / camera.aspect));
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
    render();
  };

  let currentView: BridgeView = "detail";
  const toggleView = () => {
    currentView = currentView === "detail" ? "overview" : "detail";
    const { position, target } = cameraViews[currentView];
    camera.position.set(position[0], position[1], position[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    controls.saveState();
  };

  const zoomIn = () => controls.dollyIn(0.8);
  const zoomOut = () => controls.dollyOut(0.8);
  const rotateStep = Math.PI / 18;
  const keyActions = new Map([
    ["arrowleft", () => controls.rotateLeft(rotateStep)],
    ["arrowright", () => controls.rotateLeft(-rotateStep)],
    ["arrowup", () => controls.rotateUp(rotateStep)],
    ["arrowdown", () => controls.rotateUp(-rotateStep)],
    ["+", zoomIn],
    ["=", zoomIn],
    ["-", zoomOut],
    ["f", toggleView],
    ["home", () => controls.reset()],
  ]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const action = keyActions.get(event.key.toLowerCase());
    if (!action) return;
    event.preventDefault();
    action();
  };

  const resizeObserver = new ResizeObserver(resize);

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    resizeObserver.disconnect();
    viewport.removeEventListener("keydown", onKeyDown);
    canvas.removeEventListener("dblclick", toggleView);
    canvas.removeEventListener("webglcontextlost", dispose);
    controls.dispose();

    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    scene.traverse((node) => {
      if (node instanceof InstancedMesh) node.dispose();
      if (!(node instanceof Mesh)) return;
      geometries.add(node.geometry);
      if (Array.isArray(node.material)) node.material.forEach((material) => materials.add(material));
      else materials.add(node.material);
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => {
      if ("map" in material && material.map instanceof Texture) material.map.dispose();
      material.dispose();
    });
    renderer.dispose();
    canvas.remove();
    viewport.removeAttribute("tabindex");
    viewport.removeAttribute("aria-describedby");
    viewer.removeAttribute("data-ready");
  };

  viewport.append(canvas);
  resize();
  viewer.setAttribute("data-ready", "");
  viewport.tabIndex = 0;
  viewport.setAttribute("aria-describedby", "bridge-controls");
  viewport.addEventListener("keydown", onKeyDown);
  canvas.addEventListener("dblclick", toggleView);
  canvas.addEventListener("webglcontextlost", dispose);
  resizeObserver.observe(viewport);

  return dispose;
}
