# Milo & Toto: animation and campaign coverage

## In this pass

- Start, low-speed walk and full-speed run; deceleration, a planted turn, and two subtle idle pose studies.
- Takeoff compression without input delay, velocity-driven rise/apex/fall, and distinct soft and hard landing recovery.
- Ledge-balance and partner-support reactions selected from actual stage contact. Standing on Milo is not the hand boost.
- A first reaction on entering the exit, shared victory, and the existing heavy shove and narrow passage.
- Animation Review in the local and Pages builds. Inspect 33 entries, mirror either facing, change speed/size, pause, or scrub frames. Review scenarios reuse the gameplay sprite renderer; they cannot change gameplay or award progress. The hand-boost gallery samples a real, separate simulation replay.

## Seven special moves

Open **Animation Review → Special moves** to jump straight to the barrier kick, both partner stacks, the slow partner shove in both directions, Toto’s plate handoff, the paired celebration, or the shared exit.

After the pair steps through the exit, an original fist bump plays once on the Room Complete card. Milo stoops to Toto’s height, their fists meet, then they hop and cheer. It uses the existing character art and jointed arms, never delays Next Room, and becomes a static pose with reduced motion. Use `?anim=partner_celebrate` for a direct replay.

## Toto and the moon plate

Toto compresses into his existing painted landing pose, plants both feet, and looks toward Milo after settling. Stepping off gives a quick push-off; jumping adds a short spring to the normal takeoff. The clip follows actual light-plate contact, not a cutscene timer, and never changes movement, a linked gate, or Milo's kick. Choose **Toto • Plant, hold and release the moon plate** under **Temple actions** in Animation Review. It replays the game simulation in Room 5.

## Partner stacking in both directions

- Toto on Milo: Milo raises his hands to steady Toto, and Toto has to keep his footing. He stays at his own x-coordinate if Milo walks, and falls naturally if Milo leaves the overlap. Toto can steer to keep the stack together. An idle Milo gives stable support.
- Milo on Toto is heavier-looking: Toto plants and crouches farther under the load, and Milo leans and catches his balance more visibly. The reverse stack still rides as before. Jump height, walk speed, and the separate hand boost are unchanged.
- Four original raster poses per hero (brace, carry, balance, catch), plus two raised-hand Milo variants, aligned at their soles. The upper hero follows the visual crown of the one supporting them without moving the physical collision box. On dismount the base recovers.
- The two gallery entries replay ordinary support, loss of footing, or a jump away in the same simulation as the game. This is separate from Milo’s two-handed boost.

## Hand boost: The Helping Hand

- Milo plants his feet, crouches and cups his hands. Toto moves to the shared grip, rises with it, grabs the checked ledge, and climbs onto it. Both heroes recover before control returns.
- 24 authored timing beats at 20 poses/s over the 60 Hz simulation. The paired timeline uses existing approved body poses and dedicated drawn forearms, not 24 separately illustrated full-body cels. The same hand position drives Toto’s attachment and Milo’s rendered palms.
- The fixed-step simulation checks proximity, facing, a supported landing and a swept collision path before starting. It emits `boost_attach`, `ledge_grab`, `boost_release`, and `boost_land` once. E / Boost pressed again before release lowers Toto; a newly blocked transfer triggers the same recovery.
- Open `?level=4` to play or choose **Hand boost** and **Hand boost • safe lowering** in Animation review to scrub, mirror and zoom. No legacy jumping or movement constants were changed.

## Temple actions: rooms 05–08

- Small-stone bracing and shove for either hero. Milo keeps his existing heavier pose for big stones.
- Milo’s kick plants the support foot, extends a separately drawn front leg for `kick_contact`, and recovers. A cracked door breaks and a small stone launches on that same event, only when in reach. The room blocks steering during the committed kick.
- Pressure plates depress with real weight, release once unloaded, and distinguish light and heavy requirements. A stepping/holding clip samples the live plate state.
- The six additional review clips render the same simulation outcomes as the rooms. The kick and plate clips are in-game studies using approved body art and layered motion, not final hand-painted sprite sheets.

## Temple finale: rooms 09–12

- Glass blocks characters but not the lantern beams. The beam stops at the same opaque walls, doors and stones as the guard’s sight test.
- The original stone sentinel has separate patrol, wait/turn, caught alert, knockout and asleep presentations. Milo’s rear knockout hits on the same kick marker used for crates and walls; a front kick does not interrupt the guardian.
- Two linked-to-the-puzzle automatic lifts physically carry both heroes. Guarded boarding edges prevent a waiting explorer from blocking the lowered deck. A short caught reaction leads to a retry without replaying earlier rooms.
- Four new review replays show the patrol, catch through glass, rear knockout, and lift ride. Alarm/bell gameplay is not added here.

## Crystal Caves prototype: rounds 13–16 (not in the launch menu or review gallery)

- Two new review replays show the small stone falling from an actual raised shelf and the moving lantern’s live sight rays through glass.
- Crystal tiles and blocks use separate blue-violet shading; the drawn background crystals are scenery only. The same character art and physical animation states are preserved.
- A plate sends a light cue to its own gate, so the two gates in Twin Gates read separately. Stones give a dust cue when the simulation reports landing.

## Campaign reference

The new world picker and 4 × 3 stone-style room grid are based on the supplied Jungle Temple / Crystal Caves / Lava Ruins / Sunken Kingdom / Lost City concept. The screenshot is not used as a game texture. No change to Milo or Toto’s approved design. The launch Level Select contains all 12 playable Jungle Temple rooms. Worlds 2–5 are not shown in the current build.

## Art and pipeline

Retains the approved full-body transparent frames and physics tuning. The action IDs and review timings live in src/treasure/motion-clips.ts. Gallery inputs are synthetic and the game reads simulation inputs. The two idle studies and ledge balance need dedicated expressive artwork; the low-speed walk uses the original gait at a lower cadence, not a dedicated slow-walk input.

## Not implemented

Final illustrated 24-pose production sheets, alarm patrols, action sounds, fully illustrated world cards, and the remaining campaign rooms. Some of these have legacy simulation hooks, but are not features of the three-room demo.
