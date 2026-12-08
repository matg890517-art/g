/** The six cosmetic ships (doc "Economy and shop"). Same physics for every ship. */
export type ShipId = 'vanguard' | 'comet' | 'orbiter' | 'flux' | 'prism' | 'eclipse';

export interface ShipDef { id: ShipId; name: string; price: number; frame: string }

export const SHIPS: ShipDef[] = [
  { id: 'vanguard', name: 'Vanguard', price: 0, frame: 'vanguard_normal' },
  { id: 'comet', name: 'Comet', price: 1200, frame: 'comet_normal' },
  { id: 'orbiter', name: 'Orbiter', price: 1400, frame: 'orbiter_normal' },
  { id: 'flux', name: 'Flux', price: 1600, frame: 'flux_normal' },
  { id: 'prism', name: 'Prism', price: 1800, frame: 'prism_normal' },
  { id: 'eclipse', name: 'Eclipse', price: 3200, frame: 'eclipse_normal' },
];

export const shipDef = (id: ShipId) => SHIPS.find((s) => s.id === id)!;
