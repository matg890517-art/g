/**
 * The one play input (doc "Controls"): finger, left mouse, Space, W or Up. A press that lands on
 * a UI button is not a play press. `held` is true while any play source is down.
 */
export class PlayInput {
  private pointers = new Set<number>();
  private keys = new Set<string>();
  private pressedFlag = false;
  /** Set while a popup or the platform blocks play; presses are ignored. */
  blocked = false;

  static readonly KEYS = ['Space', 'KeyW', 'ArrowUp'];

  pointerDown(id: number, onUi: boolean) {
    if (onUi || this.blocked) return;
    if (!this.held) this.pressedFlag = true;
    this.pointers.add(id);
  }
  pointerUp(id: number) { this.pointers.delete(id); }
  keyDown(code: string) {
    if (!PlayInput.KEYS.includes(code) || this.blocked) return;
    if (!this.held) this.pressedFlag = true;
    this.keys.add(code);
  }
  keyUp(code: string) { this.keys.delete(code); }
  /** Forget everything (popup opened, window lost focus). */
  reset() { this.pointers.clear(); this.keys.clear(); this.pressedFlag = false; }

  get held() { return this.pointers.size > 0 || this.keys.size > 0; }
  /** True once after a new press began; reading clears it. */
  takePressed() { const p = this.pressedFlag; this.pressedFlag = false; return p; }
}
