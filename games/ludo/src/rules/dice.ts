// Fair dice (requirements doc, choice C1): every face 1-6 has the same chance on every roll, with no
// help or correction of any kind. Uses the browser's crypto random source with rejection sampling,
// so there is no modulo bias.

const BUF = new Uint8Array(256);
let pos = BUF.length;

function nextByte(): number {
  if (pos >= BUF.length) {
    globalThis.crypto.getRandomValues(BUF);
    pos = 0;
  }
  return BUF[pos++];
}

/** One fair roll, 1-6. */
export function rollDie(): number {
  // 252 = 42 * 6: bytes 252..255 are thrown away so every face has exactly 42 of the 252 values.
  for (;;) {
    const b = nextByte();
    if (b < 252) return (b % 6) + 1;
  }
}

/** A uniform number in [0, 1) for picks that are not dice (starting seat, AI ties). */
export function random(): number {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}
