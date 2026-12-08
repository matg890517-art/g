import type Phaser from "phaser";

interface Seq { fps: number; loop: boolean; frames: string[] }

/** Which atlas holds a frame (cells, fx or ui). */
export function atlasOf(scene: Phaser.Scene, frame: string): string {
  for (const k of ["cells", "fx", "ui"]) if (scene.textures.get(k).has(frame)) return k;
  throw new Error(`frame ${frame} not found`);
}

/** Creates every animation from the asset manifest's sequences (frame order, fps, loop). */
export function loadAnimations(scene: Phaser.Scene) {
  const data = scene.cache.json.get("art-data") as { sequences: Record<string, Seq> };
  for (const [name, s] of Object.entries(data.sequences)) {
    if (scene.anims.exists(name)) continue;
    scene.anims.create({
      key: name,
      frames: s.frames.map((f) => ({ key: atlasOf(scene, f), frame: f })),
      frameRate: s.fps,
      repeat: s.loop ? -1 : 0,
    });
  }
}

/** Origin overrides from the manifest (e.g. the refill trail and the map marker). */
export function originOf(scene: Phaser.Scene, frame: string): [number, number] {
  const data = scene.cache.json.get("art-data") as { origin: Record<string, [number, number]> };
  return data.origin[frame] ?? [0.5, 0.5];
}
