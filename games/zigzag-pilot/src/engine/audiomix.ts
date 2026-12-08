/** Audio switches: Sound and Music each on/off; DareHop portal mute silences everything. */
export function audioGains(sound: boolean, music: boolean, portalMuted: boolean, paused = false) {
  const off = portalMuted || paused;
  return { sfx: !off && sound ? 1 : 0, music: !off && music ? 1 : 0 };
}
