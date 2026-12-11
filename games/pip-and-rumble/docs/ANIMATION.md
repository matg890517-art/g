# Milo & Toto: animation and campaign coverage

## In this pass

- Start, low-speed walk and full-speed run; deceleration, a planted turn, and two subtle idle pose studies.
- Takeoff compression without input delay, velocity-driven rise/apex/fall, and distinct soft and hard landing recovery.
- Ledge-balance and partner-support reactions selected from actual stage contact. Standing on Milo is not the hand boost.
- A first reaction on entering the exit, shared victory, and the existing heavy shove and narrow passage.
- Animation Review in the local and Pages builds. Inspect 28 entries, mirror either facing, change speed/size, pause, or scrub frames. Review scenarios reuse the gameplay sprite renderer; they cannot change gameplay or award progress. The hand-boost gallery samples a real, separate simulation replay.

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

## Campaign reference

The new world picker and 4 × 3 stone-style room grid are based on the supplied Jungle Temple / Crystal Caves / Lava Ruins / Sunken Kingdom / Lost City concept. The screenshot is not used as a game texture. No change to Milo or Toto’s approved design. World 1 contains eight playable preview rooms; worlds 2–5 and remaining cells are clearly marked unavailable.

## Art and pipeline

Retains the approved full-body transparent frames and physics tuning. The action IDs and review timings live in src/treasure/motion-clips.ts. Gallery inputs are synthetic and the game reads simulation inputs. The two idle studies and ledge balance need dedicated expressive artwork; the low-speed walk uses the original gait at a lower cadence, not a dedicated slow-walk input.

## Not implemented

Final illustrated 24-pose production sheets, guardian presentation and knockout, lifts, action sounds, fully illustrated world cards, and the remaining campaign rooms. Some of these have legacy simulation hooks, but are not features of the three-room demo.
