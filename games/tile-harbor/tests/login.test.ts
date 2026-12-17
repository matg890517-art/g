// Saves, the login and Coins through a fake DareHop, and its pause and mute events. Only core.ts runs, once per "page".
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const later = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
const err = (code: string) => Object.assign(new Error(code), { code });

/** An audio context whose `state` changes a moment after suspend() and resume(), in order, as in browsers. */
class SlowContext {
  state = "running"; currentTime = 0; destination = {}; sounds = 0;
  private queue = Promise.resolve();
  private to(state: string) { return (this.queue = this.queue.then(() => later(2)).then(() => { this.state = state; })); }
  suspend() { return this.to("suspended"); }
  resume() { return this.to("running"); }
  private param() { return { value: 1, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {} }; }
  createGain() { return { gain: this.param(), connect() {} }; }
  createOscillator() { this.sounds++; return { frequency: this.param(), connect() {}, start() {}, stop() {} }; }
}
let audio: SlowContext;
const local: Record<string, string> = {};
const LOCAL = "tile-harbor.profile.v1";
const elements: Record<string, any> = {};
Object.assign(globalThis, {
  window: { AudioContext: class extends SlowContext { constructor() { super(); audio = this; } } },
  localStorage: { getItem: (k: string) => local[k] ?? null, setItem: (k: string, v: string) => { local[k] = v; }, removeItem: (k: string) => { delete local[k]; } },
  document: { hidden: false, getElementById: (id: string) => elements[id] ??= { inert: false, classList: { toggle() {} } } },
});
beforeEach(() => { for (const key of Object.keys(local)) delete local[key]; });

interface Options { guest?: boolean; value?: object; coins?: number; grant?: boolean; muted?: boolean; login?: () => Promise<unknown> }
function dareHop(o: Options = {}) {
  const listeners: Record<string, ((data: unknown) => void)[]> = {};
  const fake = {
    value: (o.value ?? null) as any, revision: o.value ? 1 : 0, coins: o.coins ?? 100, calls: [] as string[],
    /** Runs inside the next storage.set, before it is checked. */
    before: undefined as undefined | (() => void),
    /** The next storage.set calls: "lost" is stored without an answer, "offline" never arrives. */
    next: [] as string[],
    getFails: 0,
    emit(name: string, data: unknown = {}) { for (const listener of listeners[name] ?? []) listener(data); },
    /** Another tab's save. */
    other(value: object, coins = 0) { fake.value = { ...value, sid: "other" }; fake.revision++; fake.coins += coins; },
    sdk: {
      on(name: string, listener: (data: unknown) => void) { (listeners[name] ??= []).push(listener); },
      init: async () => ({ player: { status: o.guest ? "guest" : "signed_in" }, settings: { muted: !!o.muted }, capabilities: [] }),
      player: o.login ? { login: () => { fake.calls.push("login"); return o.login!(); } } : {},
      game: { loading() {}, gameplayStart() { fake.calls.push("play"); }, gameplayStop() { fake.calls.push("stop"); } },
      economy: { getCoins: async () => { if (o.grant === false) throw err("capability_denied"); return { coins: fake.coins }; } },
      storage: {
        async get() { if (fake.getFails-- > 0) throw err("network_error"); return { value: structuredClone(fake.value), revision: fake.revision }; },
        async set(_key: string, value: any, w: { expectedRevision: number; coinsDelta?: number }) {
          fake.before?.(); fake.before = undefined;
          const how = fake.next.shift();
          if (how === "offline") throw err("network_error");
          if (w.expectedRevision !== fake.revision) throw err("save_conflict");
          fake.value = structuredClone(value); fake.revision++; fake.calls.push("set");
          if (!o.guest) fake.coins = Math.max(0, fake.coins + (w.coinsDelta ?? 0));
          if (how === "lost") throw err("network_error");
          return { revision: fake.revision, ...(w.coinsDelta === undefined || o.guest ? {} : { coins: fake.coins }) };
        },
      },
    },
  };
  return fake;
}
const { TH } = await import("../src/state.ts");
let pages = 0;
/** Opens the game as main.ts does. Without `fake`: outside DareHop. */
async function open(fake?: ReturnType<typeof dareHop>, beforeInit?: () => void) {
  (globalThis as any).DareHop = (globalThis as any).window.DareHop = fake?.sdk;
  await import("../src/core.ts?page" + ++pages);
  TH.toast = () => {};
  TH.game = {};
  TH.listen();
  beforeInit?.();
  await TH.sdk.init();
  await TH.syncProfile();
  TH.profile.settings.music = false; // its timer would keep the test running
  await later();
}
const save = (more: object = {}) => ({ t: 1000, coins: 240, best: { classic: 900 }, tutorial: true, ...more });

test("opening and closing the game writes nothing for a new player", async () => {
  for (const guest of [true, false]) {
    const fake = dareHop({ guest });
    await open(fake);
    TH.saveNow();
    await TH.refreshWallet();
    await later();
    assert.deepEqual([fake.calls, local], [[], {}]);
  }
});

test("a guest's game from before 1.3 moves from this browser into the DareHop save", async () => {
  local[LOCAL] = JSON.stringify(save());
  const fake = dareHop({ guest: true });
  fake.next = ["offline"];
  await open(fake);
  await later(230);
  assert.ok(local[LOCAL]); // kept until a save has it
  TH.save();
  await later(230);
  assert.deepEqual([fake.value.coins, fake.value.best.classic, local[LOCAL]], [240, 900, undefined]);
});

test("outside DareHop the game is saved in this browser", async () => {
  await open();
  TH.changeCoins(30);
  TH.save();
  await open();
  assert.equal(TH.coinBalance(), 30);
});

test("login: saves first, and afterwards this page saves nothing more", async () => {
  const fake = dareHop({ guest: true, value: save(), login: () => new Promise(() => {}) });
  await open(fake);
  assert.equal(TH.sdk.canLogin, true);
  TH.changeCoins(10);
  TH.save();
  void TH.login();
  await later();
  assert.deepEqual([fake.calls, fake.value.coins], [["set", "login"], 250]);
  TH.save();
  TH.saveNow();
  fake.emit("player", { status: "signed_in", reloadRecommended: true });
  await later(250);
  assert.deepEqual([fake.calls, elements.stage.inert], [["set", "login"], true]);
});

test("login closed or failed: what waited is saved, and the game goes on", async () => {
  for (const [code, result] of [["cancelled", "cancelled"], ["server_error", "error"]]) {
    const fake = dareHop({ guest: true, value: save(), login: async () => { TH.changeCoins(5); TH.save(); await later(); throw err(code); } });
    await open(fake);
    assert.equal(await TH.login(), result);
    await later();
    assert.deepEqual([fake.calls, fake.value.coins, elements.stage.inert], [["login", "set"], 245, false]);
  }
});

test("no login when the game cannot be saved, or when DareHop cannot do it", async () => {
  const login = async () => ({});
  const fake = dareHop({ guest: true, value: save(), login });
  await open(fake);
  TH.save();
  fake.next = ["offline"];
  assert.equal(await TH.login(), "not_saved");
  assert.deepEqual(fake.calls, []);
  for (const other of [dareHop({ guest: true }), dareHop({ login })]) {
    await open(other);
    assert.equal(TH.sdk.canLogin, false);
  }
});

test("guest Coins go to the DareHop balance once, with the save that no longer has them", async () => {
  const fake = dareHop({ value: save() });
  for (let start = 0; start < 2; start++) {
    await open(fake);
    assert.deepEqual([TH.coinBalance(), fake.coins, fake.value.coins, fake.calls], [340, 340, 0, ["set"]]);
  }
});

test("no Coins grant: the Coins stay in the save, and move when the grant comes", async () => {
  const fake = dareHop({ value: save(), grant: false });
  await open(fake);
  assert.deepEqual([TH.coinBalance(), fake.calls], [240, []]);
  fake.sdk.economy.getCoins = async () => ({ coins: fake.coins });
  await TH.refreshWallet();
  await later();
  assert.deepEqual([TH.coinBalance(), fake.coins, fake.value.coins], [340, 340, 0]);
});

test("another tab moved the Coins first: not added again; it left them: added once", async () => {
  for (const [theirs, added] of [[0, 240], [270, 0]]) {
    const fake = dareHop({ value: save() });
    fake.before = () => fake.other(save({ coins: theirs, best: { classic: 1500 }, themes: { owned: ["sunny", "coral"], current: "sunny" } }), added);
    await open(fake);
    const all = 100 + (theirs || 240);
    assert.deepEqual([fake.coins, TH.coinBalance(), fake.value.coins], [all, all, 0]);
    assert.deepEqual([TH.profile.best.classic, TH.profile.themes.owned], [1500, ["sunny", "coral"]]); // nothing it reached is lost
  }
});

test("a lost answer: the change is not added twice, also when the save cannot be read at first", async () => {
  const fake = dareHop({ value: save() });
  fake.next = ["lost"];
  await open(fake);
  assert.equal(fake.coins, 340);
  fake.getFails = 1;
  TH.changeCoins(5);
  TH.save();
  await later();
  TH.save();
  await later();
  assert.deepEqual([fake.coins, TH.coinBalance()], [345, 345]);
});

test("old browser copy, signed in: taken over once by an account without a save, never by one that has a save", async () => {
  local[LOCAL] = JSON.stringify(save());
  let fake = dareHop();
  fake.next = ["lost"];
  await open(fake);
  await open(fake);
  assert.deepEqual([fake.coins, fake.value.best.classic, local[LOCAL]], [340, 900, undefined]);

  local[LOCAL] = JSON.stringify(save());
  fake = dareHop();
  fake.before = () => fake.other(save({ coins: 0, from: 1000 }), 240); // two tabs at once
  await open(fake);
  assert.deepEqual([fake.coins, TH.coinBalance()], [340, 340]);

  local[LOCAL] = JSON.stringify(save({ t: 9000 }));
  fake = dareHop({ value: save({ t: 2000, coins: 0, best: { classic: 50 } }) });
  await open(fake);
  assert.deepEqual([fake.coins, TH.profile.best.classic, fake.calls, !!local[LOCAL]], [100, 50, [], true]);
});

test("pause stops input, the game's clock and all sound; doubled or stray events do no harm", async () => {
  const fake = dareHop();
  await open(fake);
  TH.audioUnlock();
  TH.sdk.gameplay(true);
  fake.emit("resume");
  fake.emit("pause", { reason: "ad" });
  fake.emit("pause", { reason: "hidden" });
  const clock = TH.clock();
  let fired = false;
  TH.later(() => { fired = true; }, 10);
  TH.audioUnlock(); // a tap during the pause
  const sounds = audio.sounds;
  TH.sfx.click();
  await later(60);
  assert.deepEqual([elements.stage.inert, audio.state, audio.sounds, TH.clock(), fired], [true, "suspended", sounds, clock, false]);
  assert.deepEqual(fake.calls, ["play", "stop"]);
  for (const event of ["resume", "pause", "resume"]) fake.emit(event);
  assert.ok(TH.clock() - clock < 10);
  await later(60);
  assert.deepEqual([elements.stage.inert, audio.state, fired], [false, "running", true]);
  (document as any).hidden = true; // a resume while the tab is hidden stays silent
  fake.emit("pause"); fake.emit("resume");
  await later();
  (document as any).hidden = false;
  assert.equal(audio.state, "suspended");
});

test("mute is silent at once and holds through a pause; early events hold too", async () => {
  let fake = dareHop({ muted: true });
  await open(fake);
  TH.audioUnlock();
  assert.equal(TH.audioState().level, 0); // the starting state, before the first sound
  for (const muted of [false, true]) fake.emit("settings", { muted });
  fake.emit("pause"); fake.emit("resume");
  assert.equal(TH.audioState().level, 0);
  fake.emit("settings", { muted: false });
  assert.equal(TH.audioState().level, 1);

  fake = dareHop();
  await open(fake, () => { fake.emit("pause"); fake.emit("settings", { muted: true }); });
  TH.audioUnlock();
  await later();
  assert.deepEqual([TH.audioState(), TH.paused], [{ context: "suspended", level: 0, muted: true, silent: true }, true]);
});
