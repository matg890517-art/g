/** Camera rig: smooth moves to a target position and look point, plus short impact shakes. Never jumps. */
import { Vector3, type PerspectiveCamera } from "three";

export class CameraRig {
  readonly pos = new Vector3(0, 10, -20);
  readonly look = new Vector3(0, 0, 0);
  readonly wantPos = new Vector3(0, 10, -20);
  readonly wantLook = new Vector3(0, 0, 0);
  /** How fast it follows (1/s). */
  posRate = 3.5;
  lookRate = 5;
  private shakeT = 0;
  private shakeAmp = 0;

  constructor(private camera: PerspectiveCamera) {}

  set(pos: Vector3, look: Vector3, posRate = 3.5, lookRate = 5) {
    this.wantPos.copy(pos);
    this.wantLook.copy(look);
    this.posRate = posRate;
    this.lookRate = lookRate;
  }

  /** Puts the camera there at once (scene start only). */
  snap(pos: Vector3, look: Vector3) {
    this.set(pos, look);
    this.pos.copy(pos);
    this.look.copy(look);
  }

  /** Short shake: at most 0.2 s, small amplitude. */
  shake(amount: number) {
    this.shakeT = 0.2;
    this.shakeAmp = Math.min(0.6, Math.max(this.shakeAmp, amount));
  }

  update(dt: number) {
    const kp = 1 - Math.exp(-this.posRate * dt);
    const kl = 1 - Math.exp(-this.lookRate * dt);
    this.pos.lerp(this.wantPos, kp);
    this.look.lerp(this.wantLook, kl);
    this.camera.position.copy(this.pos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeT / 0.2);
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    this.camera.lookAt(this.look);
  }
}
