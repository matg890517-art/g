/**
 * Draws every Planck fixture with Phaser Graphics as plain shapes.
 * Use it for the "plain shapes first" stage and as a debug overlay (?debug) once art is in.
 * Colours come from the Tag on the fixture or body (color / line); hidden tags are skipped.
 */
import type Phaser from "phaser";
import type { Body, Fixture } from "planck";
import { PPM, tagOf, type PhysicsWorld } from "./world";

export interface DrawOptions {
  /** Default fill when a tag has no colour. */
  fill?: number;
  /** Default outline. */
  line?: number;
  lineWidth?: number;
  /** Fill alpha (debug overlay: 0). */
  alpha?: number;
  /** Skip static bodies (the ground is usually drawn once, separately). */
  skipStatic?: boolean;
}

export function drawWorld(g: Phaser.GameObjects.Graphics, pw: PhysicsWorld, o: DrawOptions = {}): void {
  g.clear();
  for (let b: Body | null = pw.world.getBodyList(); b; b = b.getNext()) {
    if (o.skipStatic && b.isStatic()) continue;
    for (let f: Fixture | null = b.getFixtureList(); f; f = f.getNext()) drawFixture(g, b, f, o);
  }
}

export function drawFixture(g: Phaser.GameObjects.Graphics, b: Body, f: Fixture, o: DrawOptions = {}): void {
  const t = tagOf(f);
  if (t?.hidden) return;
  const fill = t?.color ?? o.fill ?? 0x8899aa;
  const line = t?.line ?? o.line ?? 0x223344;
  const alpha = o.alpha ?? 1;
  g.lineStyle(o.lineWidth ?? 2, line, 1);
  g.fillStyle(fill, alpha);
  const shape = f.getShape();
  const xf = b.getTransform();
  const type = shape.getType();
  if (type === "circle") {
    const c = shape as unknown as { m_p: { x: number; y: number }; m_radius: number };
    const p = b.getWorldPoint(c.m_p);
    const r = c.m_radius * PPM;
    if (alpha > 0) g.fillCircle(p.x * PPM, p.y * PPM, r);
    g.strokeCircle(p.x * PPM, p.y * PPM, r);
    // a spoke so rolling is visible
    const a = b.getAngle();
    g.lineBetween(p.x * PPM, p.y * PPM, p.x * PPM + Math.cos(a) * r, p.y * PPM + Math.sin(a) * r);
  } else if (type === "polygon") {
    const poly = shape as unknown as { m_vertices: { x: number; y: number }[] };
    const pts = poly.m_vertices.map((v) => {
      const w = { x: xf.q.c * v.x - xf.q.s * v.y + xf.p.x, y: xf.q.s * v.x + xf.q.c * v.y + xf.p.y };
      return { x: w.x * PPM, y: w.y * PPM };
    });
    if (alpha > 0) g.fillPoints(pts, true);
    g.strokePoints(pts, true);
  } else if (type === "chain" || type === "edge") {
    const ch = shape as unknown as { m_vertices?: { x: number; y: number }[]; m_vertex1?: any; m_vertex2?: any };
    const verts = ch.m_vertices ?? [ch.m_vertex1, ch.m_vertex2];
    const pts = verts.map((v) => {
      const w = b.getWorldPoint(v);
      return { x: w.x * PPM, y: w.y * PPM };
    });
    g.strokePoints(pts, false);
  }
}
