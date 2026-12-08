// Minimal type for the one Node API the music test uses (the project has no @types/node).
declare module 'node:fs' { export function readFileSync(path: string): Uint8Array; }
