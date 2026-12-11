export function createImpactAudio() {
  let context: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  let output: GainNode | undefined;
  let muted = false;

  return {
    unlock() {
      if (!context && typeof AudioContext !== 'undefined') {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = Number(!muted);
        output.connect(context.destination);
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * .15), context.sampleRate);
        const data = noise.getChannelData(0);
        let seed = 17;
        for (let i = 0; i < data.length; i++) {
          seed = (seed * 16807) % 2147483647;
          data[i] = seed / 1073741824 - 1;
        }
      }
      if (context?.state === 'suspended') void context.resume().catch(() => {});
    },
    mute(value: boolean) {
      muted = value;
      if (output && context) output.gain.setValueAtTime(Number(!muted),context.currentTime);
    },
    impact() {
      if (!context || !noise || !output || muted || context.state !== 'running') return;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const now = context.currentTime;
      source.buffer = noise;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(850,now);
      filter.frequency.exponentialRampToValueAtTime(160,now+.14);
      gain.gain.setValueAtTime(.19,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+.15);
      source.connect(filter).connect(gain).connect(output);
      source.start();
    },
    dispose() { if (context) void context.close(); },
  };
}
