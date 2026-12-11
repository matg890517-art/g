const palette = [
  { name: 'Blue', hex: 0x5bc9ff },
  { name: 'Orange', hex: 0xffa843 },
  { name: 'Violet', hex: 0xd1a2ff },
  { name: 'Mint', hex: 0x79edae },
  { name: 'Pink', hex: 0xff97c3 },
] as const;

export function exitColor(levelId: number) {
  return palette[(levelId - 1) % palette.length];
}
