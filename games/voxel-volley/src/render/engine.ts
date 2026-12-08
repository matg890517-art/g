/**
 * Renderer, scene, camera and the one animation loop. Phones first: pixel ratio ≤ 2 (1 with ?bg=flat),
 * one shadow light at most, the loop stops on pause and hidden tabs.
 */
import { Color, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from "three";

export interface EngineOptions {
  /** Lighter graphics: pixel ratio 1, no shadows. */
  flat: boolean;
}

export class Engine {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 600);
  portrait = false;
  private tickFn: ((dt: number) => void) | null = null;
  private last = 0;
  private running = false;
  private resizeHandlers: ((w: number, h: number, portrait: boolean) => void)[] = [];

  constructor(readonly container: HTMLElement, readonly opts: EngineOptions) {
    this.renderer = new WebGLRenderer({ antialias: !opts.flat, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(opts.flat ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = !opts.flat;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(0x87c8f0);
    container.appendChild(this.renderer.domElement);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.resize();
  }

  onResize(fn: (w: number, h: number, portrait: boolean) => void) {
    this.resizeHandlers.push(fn);
    fn(this.container.clientWidth, this.container.clientHeight, this.portrait);
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.portrait = h > w;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    // Landscape: a narrower view brings the far tank closer. Portrait: wider, so the road still fits.
    this.camera.fov = this.portrait ? 62 : 46;
    this.camera.updateProjectionMatrix();
    for (const f of this.resizeHandlers) f(w, h, this.portrait);
  }

  /** Starts the loop; `tick` gets the real frame time in seconds (clamped to 0.1). */
  start(tick: (dt: number) => void) {
    this.tickFn = tick;
    this.resume();
  }

  resume() {
    if (this.running || !this.tickFn) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.tickFn!(dt);
      this.renderer.render(this.scene, this.camera);
    });
  }

  pause() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  get isRunning() {
    return this.running;
  }

  /** World point → CSS pixels inside the container (null when behind the camera). */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return {
      x: ((v.x + 1) / 2) * this.container.clientWidth,
      y: ((1 - v.y) / 2) * this.container.clientHeight,
    };
  }
}

/** Static check for WebGL, so we can show a message instead of a blank screen. */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
