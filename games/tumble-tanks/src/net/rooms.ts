/**
 * Online play through DareHop rooms (SDK 1.4, docs/ROOMS.md in the DareHop repo).
 *
 * The game opens no connection itself: DareHop.rooms.* passes messages between the players of a room, and the
 * room's host (its creator, or the next player when they leave) is the battle's referee. Rooms exist on DareHop
 * and in its Game kit and preview; in test mode (the game opened alone) and without the SDK only the practice
 * duel against the computer is offered.
 *
 * `Room` is one room from joining to leaving: the lobby (who is here, with which tank; the host's settings) and
 * the Link the battles use. Lobby messages: "hello" (my tank), "seat" (the host's settings), "go" (start).
 */
import type { HeroOpt } from "../core/battle";
import type { PlayerTankId } from "../data/tanks";
import type { Link, Msg } from "./session";

export interface Member {
  id: string;
  name: string;
  status: "connected" | "reconnecting";
}
interface RoomData {
  code: string;
  you: string;
  hostId: string;
  members: Member[];
  maxPlayers: number;
  joinable: boolean;
  public: boolean;
  meta: unknown;
}
interface RoomsApi {
  readonly invite: string | null;
  create(o: { maxPlayers?: number; public?: boolean; meta?: unknown }): Promise<RoomData>;
  join(code: string): Promise<RoomData>;
  quickJoin(o: { maxPlayers?: number; meta?: unknown }): Promise<RoomData>;
  send(data: unknown, to?: string): Promise<null>;
  update(o: { joinable?: boolean; meta?: unknown }): Promise<RoomData>;
  leave(): Promise<null>;
  inviteLink(): Promise<{ url: string }>;
}
interface Sdk {
  rooms?: RoomsApi;
  on(name: string, fn: (d: any) => void): () => void;
}

export type OnlineMode = "duel" | "coop";
/** What the host has chosen in the lobby. */
export interface Seat {
  mode: OnlineMode;
  /** Arena number (duel) or level number (co-op). */
  level: number;
  /** Fill free places with computer tanks (duel: up to 2 or 4 tanks). */
  fill: boolean;
}
/** A battle to start: the same on every screen. */
export interface MatchSetup extends Seat {
  seed: number;
  heroes: HeroOpt[];
  /** Round number in this room. */
  n: number;
}

export const MAX_PLAYERS = 4;
const CPU_NAMES = ["Rusty", "Bolt", "Pepper"];
const TANK_IDS: PlayerTankId[] = ["rookie", "bastion", "sapper", "skyhook"];

/** Why online play is not offered here, or null when it is. */
export function roomsUnavailable(env: string, caps: readonly string[]): string | null {
  const sdk = (window as any).DareHop as Sdk | undefined;
  if (!sdk?.rooms || env === "local" || env === "test") return "Online play works on DareHop.";
  if (env === "portal" && !caps.includes("rooms.use")) return "Online play isn't switched on for this game yet.";
  return null;
}

/** A short, kind sentence for a rooms error. */
export function roomError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  return (
    ({
      room_not_found: "No room with that code.",
      room_full: "That room is full.",
      room_closed: "That room has closed.",
      wrong_build: "That room plays another version of the game.",
      already_in_room: "You are already in a room.",
      rate_limited: "Too fast. Wait a moment and try again.",
      rooms_unavailable: "Online play isn't available right now.",
      capability_denied: "Online play isn't switched on for this game yet.",
      not_supported: "Online play works on DareHop.",
    } as Record<string, string>)[code] ?? "Couldn't reach the room. Try again."
  );
}

export class Room implements Link {
  data: RoomData | null = null;
  seat: Seat = { mode: "duel", level: 101, fill: true };
  /** Tank each member drives (from their "hello"). */
  readonly tanks = new Map<string, PlayerTankId>();
  connection: "connected" | "reconnecting" = "connected";
  /** Rounds started in this room. */
  round = 0;
  /** Set by whichever screen is showing. */
  onChange: () => void = () => undefined;
  onGo: (m: MatchSetup) => void = () => undefined;
  onLeft: (id: string) => void = () => undefined;
  onClosed: (why: string) => void = () => undefined;
  private fns = new Set<(from: string, d: Msg) => void>();
  private offs: (() => void)[] = [];
  private sdk: Sdk;

  constructor(private myTank: () => PlayerTankId) {
    this.sdk = (window as any).DareHop as Sdk;
    const on = (n: string, f: (d: any) => void) => this.offs.push(this.sdk.on(n, f));
    on("rooms.message", (d) => this.receive(d.from, d.data as Msg));
    on("rooms.joined", (d) => {
      if (!this.data) return;
      if (!this.data.members.some((m) => m.id === d.member.id)) this.data.members.push(d.member);
      // the newcomer learns my tank and (from the host) the settings
      this.hello(d.member.id);
      if (this.isHost) this.send({ t: "seat", ...this.seat, n: this.round }, d.member.id);
      this.onChange();
    });
    on("rooms.left", (d) => {
      if (!this.data) return;
      this.data.members = this.data.members.filter((m) => m.id !== d.memberId);
      this.tanks.delete(d.memberId);
      this.onLeft(d.memberId);
      this.onChange();
    });
    on("rooms.host", (d) => {
      if (this.data) this.data.hostId = d.hostId;
      this.onChange();
    });
    on("rooms.closed", (d) => {
      this.data = null;
      const why =
        ({ other_tab: "You opened the game in another tab.", idle: "The room closed after 10 quiet minutes.", connection_lost: "The connection was lost.", ops: "The room was closed.", server_restart: "DareHop restarted the rooms. Make a new one.", lifetime: "The room was open for 6 hours and closed." } as Record<string, string>)[d.reason] ?? "The room closed.";
      this.onClosed(why);
      this.onChange();
    });
    on("rooms.connection", (d) => {
      this.connection = d.state;
      this.onChange();
    });
  }

  private get api(): RoomsApi {
    return this.sdk.rooms!;
  }
  get invite(): string | null {
    return this.api.invite;
  }
  get isHost(): boolean {
    return !!this.data && this.data.hostId === this.data.you;
  }
  // Link
  get me(): string {
    return this.data?.you ?? "";
  }
  host(): string {
    return this.data?.hostId ?? "";
  }
  send(d: Msg, to?: string): void {
    if (!this.data) return;
    // a rate limit or a drop: the next state message puts it right
    this.api.send(d, to).catch(() => undefined);
  }
  onMessage(fn: (from: string, d: Msg) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  async create(): Promise<void> {
    this.enter(await this.api.create({ maxPlayers: MAX_PLAYERS, public: false, meta: { v: 1 } }));
  }
  async quick(): Promise<void> {
    this.enter(await this.api.quickJoin({ maxPlayers: MAX_PLAYERS, meta: { v: 1 } }));
  }
  async join(code: string): Promise<void> {
    this.enter(await this.api.join(code.trim().toUpperCase()));
  }
  private enter(r: RoomData): void {
    this.data = r;
    this.tanks.clear();
    this.tanks.set(r.you, this.myTank());
    this.hello();
    this.onChange();
  }
  async leave(): Promise<void> {
    if (!this.data) return;
    this.data = null;
    this.onChange();
    try {
      await this.api.leave();
    } catch {
      /* already out */
    }
  }
  async inviteUrl(): Promise<string> {
    return (await this.api.inviteLink()).url;
  }
  /** Host: no one joins during a battle; open again in the lobby. */
  setJoinable(on: boolean): void {
    if (this.isHost) this.api.update({ joinable: on }).catch(() => undefined);
  }

  /** Tells the room (or one member) which tank I drive. */
  hello(to?: string): void {
    this.tanks.set(this.me, this.myTank());
    this.send({ t: "hello", tank: this.myTank() }, to);
  }
  /** Host: changes the settings and tells everyone. */
  setSeat(s: Partial<Seat>): void {
    if (!this.isHost) return;
    this.seat = { ...this.seat, ...s };
    this.send({ t: "seat", ...this.seat, n: this.round });
    this.onChange();
  }

  /** Host: builds the battle from who is here, tells everyone, and returns it. Duel seats alternate teams. */
  start(seed: number): MatchSetup | null {
    const r = this.data;
    if (!r || !this.isHost) return null;
    const heroes: HeroOpt[] = r.members.slice(0, MAX_PLAYERS).map((m) => ({ id: m.id, name: m.name, tank: this.tanks.get(m.id) ?? "rookie" }));
    if (this.seat.mode === "duel" && this.seat.fill) {
      const want = heroes.length <= 2 ? 2 : 4;
      for (let i = 0; heroes.length < want; i++) heroes.push({ id: "cpu:" + (i + 1), name: CPU_NAMES[i % CPU_NAMES.length], tank: TANK_IDS[(seed + i) % TANK_IDS.length], bot: true });
    }
    if (this.seat.mode === "duel" && heroes.length < 2) return null;
    const m: MatchSetup = { ...this.seat, seed, heroes, n: ++this.round };
    this.send({ t: "go", ...m });
    this.setJoinable(false);
    return m;
  }

  private receive(from: string, d: Msg): void {
    if (d.t === "hello") {
      if (TANK_IDS.includes(d.tank as PlayerTankId)) this.tanks.set(from, d.tank as PlayerTankId);
      this.onChange();
    } else if (d.t === "seat") {
      if (from !== this.host()) return;
      this.seat = { mode: d.mode === "coop" ? "coop" : "duel", level: Number(d.level) || 101, fill: !!d.fill };
      this.round = Math.max(this.round, Number(d.n) || 0);
      this.onChange();
    } else if (d.t === "go") {
      if (from !== this.host()) return;
      const m = d as unknown as MatchSetup;
      if (!Array.isArray(m.heroes) || !m.heroes.some((h) => h.id === this.me)) return;
      this.round = m.n;
      this.seat = { mode: m.mode, level: m.level, fill: m.fill };
      this.onGo(m);
    } else this.fns.forEach((f) => f(from, d));
  }

  dispose(): void {
    this.offs.forEach((f) => f());
  }
}
