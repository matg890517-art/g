/**
 * One online battle over a room (no Phaser, no DareHop here: `Link` is the room; tests use a fake one).
 *
 * The room's host is the referee: its Battle decides everything. 10 times a second it sends one message with
 * the state of the moving things (Battle.snap) and what happened since the last one (Battle.net). Every other
 * player sends only their controls, when they change and 5 times a second, plus card picks and booster presses.
 * When the host leaves, the room names the next one and that player's game carries on as the referee.
 *
 * DareHop rooms allow 20 messages a second per player and 4,096 characters a message: see SEND_EVERY and MAX_CHARS.
 */
import type { Battle, NetEvent, Snap } from "../core/battle";

export interface Link {
  /** This player's id in the room. */
  readonly me: string;
  /** The current host's id. */
  host(): string;
  send(data: Msg, to?: string): void;
  onMessage(fn: (from: string, data: Msg) => void): () => void;
}

export type Msg =
  /** Referee → all: state + events. */
  | { t: "s"; s: Snap | null; ev: NetEvent[] }
  /** Player → referee: drive, fire held, aim key, barrel angle. */
  | { t: "i"; m: number; f: number; a: number; ta: number }
  /** Player → referee: a card pick or a booster press. */
  | { t: "r"; ev: NetEvent }
  /** Lobby messages (src/net/lobby.ts). */
  | { t: "go" | "seat" | "hello"; [k: string]: unknown };

const SEND_EVERY = 0.1;
const INPUT_EVERY = 0.2;
const INPUT_MIN_GAP = 0.07;
const MAX_CHARS = 3600;

export class Session {
  private sendT = 0;
  private inputT = 0;
  private sinceInput = 9;
  private lastInput = "";
  private off: () => void;
  /** Seconds since the referee's last message (the HUD shows "Waiting for the host…" when this grows). */
  quiet = 0;

  constructor(
    readonly battle: Battle,
    readonly link: Link,
  ) {
    this.off = link.onMessage((from, d) => this.receive(from, d));
  }

  get isHost(): boolean {
    return this.link.host() === this.link.me;
  }

  /** Call once per simulated step (dt = the step), after Battle.step(). */
  tick(dt: number): void {
    const b = this.battle;
    if (this.isHost) {
      if (b.puppet) b.promote();
      this.quiet = 0;
      this.sendT += dt;
      if (this.sendT >= SEND_EVERY) {
        this.sendT = 0;
        this.sendState();
      }
      return;
    }
    this.quiet += dt;
    // my controls
    this.inputT += dt;
    this.sinceInput += dt;
    const i = b.input;
    const key = `${i.move}|${i.fire ? 1 : 0}|${i.aim}`;
    if ((key !== this.lastInput && this.sinceInput >= INPUT_MIN_GAP) || this.inputT >= INPUT_EVERY) {
      this.lastInput = key;
      this.inputT = 0;
      this.sinceInput = 0;
      this.link.send({ t: "i", m: i.move, f: i.fire ? 1 : 0, a: i.aim, ta: Math.round(b.player.aim * 1000) / 1000 }, this.link.host());
    }
    for (const ev of b.toHost.splice(0)) this.link.send({ t: "r", ev }, this.link.host());
  }

  /** The state now, with every waiting event; long event lists go out in more than one message. */
  private sendState(): void {
    const b = this.battle;
    const ev = b.net.splice(0);
    const snap = b.snap();
    let part: NetEvent[] = [];
    let size = JSON.stringify(snap).length;
    for (const e of ev) {
      const n = JSON.stringify(e).length + 1;
      if (size + n > MAX_CHARS) {
        // events first, in order; the state rides with the last part
        this.link.send({ t: "s", s: null, ev: part });
        part = [];
        size = JSON.stringify(snap).length;
      }
      part.push(e);
      size += n;
    }
    this.link.send({ t: "s", s: snap, ev: part });
  }

  /** The end of a battle must reach everyone even if no more steps run: send what is waiting now. */
  flush(): void {
    if (this.isHost && !this.battle.puppet) this.sendState();
  }

  private receive(from: string, d: Msg): void {
    const b = this.battle;
    if (d.t === "s") {
      if (from !== this.link.host() || !b.puppet) return;
      this.quiet = 0;
      for (const e of d.ev) b.applyNet(e);
      if (d.s) b.applySnap(d.s as Snap);
    } else if (d.t === "i") {
      if (!b.puppet) b.setInput(from, d.m as number, !!d.f, d.a as number, d.ta as number);
    } else if (d.t === "r") {
      if (!b.puppet) b.request(from, d.ev as NetEvent);
    }
  }

  /** A player left the room: the computer drives their tank from now on. */
  left(id: string): void {
    this.battle.setGone(id);
  }

  dispose(): void {
    this.off();
  }
}

/** Tests: players in one process. Messages arrive when flush() runs (one network tick later). */
export class FakeRoom {
  private queue: { from: string; to?: string; data: Msg }[] = [];
  private links = new Map<string, FakeLink>();
  hostId = "";
  now = 0;
  /** Every message sent: who, how long, when. */
  readonly log: { from: string; size: number; at: number }[] = [];
  join(id: string): Link {
    const l = new FakeLink(id, this);
    this.links.set(id, l);
    if (!this.hostId) this.hostId = id;
    return l;
  }
  leave(id: string): void {
    this.links.delete(id);
    if (this.hostId === id) this.hostId = [...this.links.keys()][0] ?? "";
  }
  post(from: string, data: Msg, to?: string): void {
    if (!this.links.has(from)) return;
    const text = JSON.stringify(data);
    this.log.push({ from, size: text.length, at: this.now });
    this.queue.push({ from, to, data: JSON.parse(text) });
  }
  flush(): void {
    const q = this.queue;
    this.queue = [];
    for (const m of q) for (const [id, l] of this.links) if (id !== m.from && (!m.to || m.to === id)) l.deliver(m.from, m.data);
  }
}
class FakeLink implements Link {
  private fns = new Set<(from: string, d: Msg) => void>();
  constructor(
    readonly me: string,
    private room: FakeRoom,
  ) {}
  host(): string {
    return this.room.hostId;
  }
  send(data: Msg, to?: string): void {
    this.room.post(this.me, data, to);
  }
  onMessage(fn: (from: string, d: Msg) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }
  deliver(from: string, d: Msg): void {
    this.fns.forEach((f) => f(from, d));
  }
}
