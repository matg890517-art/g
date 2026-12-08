declare module "*.css";

// Phaser 4's Graphics accepts plain {x, y} points at run time; its types ask for Vector2.
declare namespace Phaser.GameObjects {
  interface Graphics {
    fillPoints(points: { x: number; y: number }[], closeShape?: boolean, closePath?: boolean, endIndex?: number): this;
    strokePoints(points: { x: number; y: number }[], closeShape?: boolean, closePath?: boolean, endIndex?: number): this;
  }
}
