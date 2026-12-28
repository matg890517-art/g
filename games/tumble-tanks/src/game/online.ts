/** The one room this game is in (or none), and the battle the next BattleScene should run. */
import type { PlayerTankId } from "../data/tanks";
import { Room, roomsUnavailable, type MatchSetup } from "../net/rooms";
import { platform } from "../platform/platform";
import { SW } from "../debug/switches";
import { store } from "./app";

let room: Room | null = null;

/** Why online play is not offered here (shown under the button), or null. */
export function onlineBlocked(): string | null {
  return roomsUnavailable(platform.env, platform.caps);
}
export function myTank(): PlayerTankId {
  return (store.data.tanks.includes(store.data.tank) || SW.unlock ? store.data.tank : "rookie") as PlayerTankId;
}
/** The room object (made on first use; only where rooms exist). */
export function theRoom(): Room {
  if (!room) room = new Room(myTank);
  return room;
}
export function roomOrNull(): Room | null {
  return room;
}

/** A battle that is not the campaign: a practice duel (no room) or a room's battle. */
export interface Versus {
  setup: MatchSetup;
  /** My hero's id in setup.heroes. */
  me: string;
  /** In a room (false = practice against the computer). */
  online: boolean;
}
