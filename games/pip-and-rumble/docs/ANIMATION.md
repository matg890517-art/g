# Milo & Toto: animation foundation

## In this pass

- Start, low-speed walk and full-speed run; deceleration, a planted turn, and two subtle idle pose studies.
- Takeoff compression without input delay, velocity-driven rise/apex/fall, and distinct soft and hard landing recovery.
- Ledge-balance and partner-support reactions selected from actual stage contact. Standing on Milo is not the hand boost.
- A first reaction on entering the exit, shared victory, and the existing heavy shove and narrow passage.
- Animation Review in the local and Pages builds. Inspect 20 entries, mirror either facing, change speed/size, pause, or scrub frames. Review scenarios reuse the gameplay sprite renderer; they cannot change gameplay or award progress.

## Art and pipeline

Reuses the approved full-body transparent frames with no new character art or physics tuning. The action IDs and review timings live in src/treasure/motion-clips.ts. Gallery inputs are synthetic and the game reads simulation inputs. The two idle studies and ledge balance need dedicated expressive artwork; the low-speed walk uses the original gait at a lower cadence, not a dedicated slow-walk input.

## Not implemented

Hand boost with hand anchor and ledge transfer; all kicks, breakable-wall and guardian presentation; lift/plate presentation and action sounds; the 60-round campaign. Some of these have legacy simulation hooks, but are not features of the three-room demo.
