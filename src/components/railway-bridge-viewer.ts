import {
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createRailwayBridge } from "./railway-bridge-scene";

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
  const camera = new OrthographicCamera(-20, 20, 9, -9, 0.1, 130);
  camera.position.set(14, 15, 28);

  const keyLight = new DirectionalLight("#fff2da", 2.35);
  keyLight.position.set(-11, 20, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 17;
  keyLight.shadow.camera.bottom = -17;
  keyLight.shadow.camera.far = 60;
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.normalBias = 0.035;
  keyLight.shadow.radius = 4;

  const floor = new Mesh(new PlaneGeometry(90, 90), new ShadowMaterial({ opacity: 0.09 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.88;
  floor.receiveShadow = true;
  scene.add(new HemisphereLight("#fffaf1", "#c2d7cd", 1.95), keyLight, floor, createRailwayBridge());

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.48, 0);
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.autoRotateSpeed = 0.75;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.minZoom = 0.7;
  controls.maxZoom = 3.5;
  controls.update();
  controls.saveState();

  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  const resize = () => {
    const { clientWidth, clientHeight } = viewport;
    if (!clientWidth || !clientHeight) return;
    const aspect = clientWidth / clientHeight;
    const width = Math.max(35.7, aspect * 16.05);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = width / aspect / 2;
    camera.bottom = -width / aspect / 2;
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
    const action = event.target.closest("button")?.dataset.action;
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
    keyLight.shadow.dispose();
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
  setSpinning(!motion.matches);

  return dispose;
}
