import type { Model } from './levels.ts';

export const taxiHelp = ['Taxi', 'Completes one full lap, then takes the next available exit.'] as const;
export const deliveryHelp = ['Delivery truck', 'Completes two full laps, then takes the next available exit.'] as const;

interface HelpPage {
  title: string;
  description: string;
  tip: string;
  models: readonly Model[];
  cue: string;
  accent?: string;
  artwork?: string;
  note?: string;
}

export const helpPages: readonly HelpPage[] = [
  { artwork: 'normal', title: 'Normal cars', description: 'Normal cars join the loop and keep driving.',
    tip: 'Wait for a clear gap, then tap the board or press Space to release a car.',
    models: ['sedan', 'suv'], cue: '↻' },
  { artwork: 'crash', title: 'Crashes', description: 'A collision ends the round.',
    tip: 'Wait for a clear gap and tap to restart after a collision.', models: ['sedan', 'suv'], cue: '!' },
  { artwork: 'exit', title: 'Match the exit', description: 'A car marked for exit follows the road with the matching sign color.',
    tip: 'The level ends when the last queued car merges into the loop.',
    models: ['sedan'], cue: 'Exit →', accent: 'blue' },
  { artwork: 'police', title: 'Police', description: 'Police marks one eligible normal car ahead for exit.',
    tip: 'Police skips special vehicles and cars already marked for exit.',
    models: ['police', 'ambulance', 'sedan'], cue: '→ 1' },
  { artwork: 'fire', title: 'Fire truck', description: 'A fire truck marks up to two eligible normal cars ahead, then takes the first available exit.',
    tip: 'Fire trucks skip taxis, delivery trucks, and other special vehicles.',
    models: ['firetruck', 'suv', 'sedan'], cue: '→ 2', note: 'The fire truck takes the first available exit after merging.' },
  { artwork: 'garbage', title: 'Garbage truck', description: 'A garbage truck marks one eligible normal car behind it for exit.',
    tip: 'It searches backward along the loop, skipping special vehicles and marked cars.',
    models: ['sedan', 'garbage-truck'], cue: '1 ←', note: 'The garbage truck takes the first available exit after merging.' },
  { artwork: 'heavy', title: 'Heavy truck', description: 'Heavy trucks need a larger gap to merge.',
    tip: 'Wait for a bigger opening before releasing one.',
    models: ['truck', 'sedan'], cue: '↔' },
  { artwork: 'skins', title: 'Skins', description: 'Skins change how a vehicle looks while keeping its driving rules.',
    tip: 'Clear milestone levels to unlock more skins. Open Map → Skins to equip them.',
    models: ['race', 'kart-oobi', 'suv-luxury'], cue: '★' },
  { artwork: 'taxi', title: taxiHelp[0], description: taxiHelp[1],
    tip: 'Count the lap from the point where the taxi merges.',
    models: ['taxi'], cue: '1 lap', accent: 'gold' },
  { artwork: 'delivery', title: deliveryHelp[0], description: deliveryHelp[1],
    tip: 'The flatbed delivery skin follows the same two-lap rule.',
    models: ['delivery'], cue: '2 laps', accent: 'violet' },
  { title: 'Ambulance', description: 'An ambulance takes the first available exit after merging.',
    tip: 'If the exit is occupied, it continues to the next opening.',
    models: ['ambulance'], cue: 'Exit →', accent: 'blue' },
];
