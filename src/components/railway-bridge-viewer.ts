import {
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { bridgeLength, createRailwayBridge, curvedSpanLength } from "./railway-bridge-scene";

const cameraViews = {
  detail: {
    position: [-17, 15, 45],
    target: [(2 * curvedSpanLength) / 3, -5.6, 0],
  },
  overview: {
    position: [bridgeLength / 2, 24, 276],
    target: [bridgeLength / 2, -1.8, 0],
  },
} as const;

type BridgeView = keyof typeof cameraViews;

export function mountBridgeViewer(viewer: HTMLElement) {
  const viewport = viewer.querySelector<HTMLElement>("[data-viewport]");
  const spin = viewer.querySelector<HTMLButtonElement>('[data-action="spin"]');
  if (!viewport || !spin) return;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return;
  }

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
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
  controls.autoRotateSpeed = 0.75;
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

  let visible = false;
  let previousTime: number | undefined;
  const tick = (time: number) => {
    controls.update(previousTime === undefined ? 0 : Math.min((time - previousTime) / 1000, 0.08));
    previousTime = time;
  };

  const syncAnimation = () => {
    previousTime = undefined;
    renderer.setAnimationLoop(visible && controls.autoRotate ? tick : null);
  };

  const setSpinning = (value: boolean) => {
    if (controls.autoRotate === value) return;
    controls.autoRotate = value;
    spin.setAttribute("aria-pressed", String(value));
    syncAnimation();
  };

  const stopSpinning = () => setSpinning(false);
  const respectMotion = () => {
    if (motion.matches) stopSpinning();
  };

  const viewButtons = viewer.querySelectorAll<HTMLButtonElement>("[data-view]");
  const setView = (view: BridgeView) => {
    const { position, target } = cameraViews[view];
    camera.position.set(position[0], position[1], position[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    controls.saveState();
    viewButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.view === view)));
  };

  const cameraActions = {
    "zoom-in": () => controls.dollyIn(0.8),
    "zoom-out": () => controls.dollyOut(0.8),
    reset: () => controls.reset(),
  };

  const rotateStep = Math.PI / 18;
  const keyActions = new Map([
    ["ArrowLeft", () => controls.rotateLeft(rotateStep)],
    ["ArrowRight", () => controls.rotateLeft(-rotateStep)],
    ["ArrowUp", () => controls.rotateUp(rotateStep)],
    ["ArrowDown", () => controls.rotateUp(-rotateStep)],
    ["+", cameraActions["zoom-in"]],
    ["=", cameraActions["zoom-in"]],
    ["-", cameraActions["zoom-out"]],
    ["Home", cameraActions.reset],
  ]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const action = keyActions.get(event.key);
    if (!action) return;
    event.preventDefault();
    stopSpinning();
    action();
  };

  const onToolbarClick = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    const action = button?.dataset.action;
    const view = button?.dataset.view;
    if (view === "detail" || view === "overview") {
      stopSpinning();
      setView(view);
    }
    if (action === "spin") setSpinning(!controls.autoRotate);
    if (action === "zoom-in" || action === "zoom-out" || action === "reset") {
      stopSpinning();
      cameraActions[action]();
    }
  };

  const resizeObserver = new ResizeObserver(resize);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  });

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    motion.removeEventListener("change", respectMotion);
    viewport.removeEventListener("keydown", onKeyDown);
    viewer.removeEventListener("click", onToolbarClick);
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
    materials.forEach((material) => material.dispose());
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
  viewer.addEventListener("click", onToolbarClick);
  canvas.addEventListener("webglcontextlost", dispose);
  controls.addEventListener("start", stopSpinning);
  motion.addEventListener("change", respectMotion);
  resizeObserver.observe(viewport);
  intersectionObserver.observe(viewport);
  spin.setAttribute("aria-pressed", "false");
  setView("detail");

  return dispose;
}
