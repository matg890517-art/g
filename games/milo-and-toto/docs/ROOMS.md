# Rooms (design notes)

Four chapters of five rooms. Each room teaches or combines one idea and tempts one wrong idea; `pnpm test` plays the wrong idea and checks that it does not win. The order follows the usual co-op puzzle teaching pattern (introduce one object alone, then combine it with what came before); the layouts are our own. Maps and bot solves live in `tools/rooms/ch1.ts` … `ch4.ts` (play order in `tools/author.ts`).

## Chapter 1 · Jungle Edge (the basics)

| Room | The idea | The tempting wrong idea |
|---|---|---|
| 1-1 Meet Up | Start apart: Toto runs the top path through a low tunnel, Milo kicks the cracked wall on the bottom path. | Milo looking for a way through Toto's tunnel. |
| 1-2 Hold the Gate | Plates work only while pressed. Toto lets Milo out; Milo holds the treasure gate for Toto; Toto holds it from inside for Milo. | Letting Milo out and walking to the gate together. |
| 1-3 Over the Wall | Toto stands on Milo's head to reach the window, then holds the plate that opens the gate for Milo. | Toto trying the wall alone. |
| 1-4 Trapdoor | A trapdoor drops whoever stands on it. The plate downstairs is heavy, so Milo must go down first and hold it for Toto. | Toto going down first and stranding Milo. |
| 1-5 Kick It In | Toto pushes the stone off its plate; Milo kicks it through the low tunnel onto the far plate. | Toto carrying the stone through the tunnel himself. |

## Chapter 2 · Treetop Canopy (weight and machines)

| Room | The idea | The tempting wrong idea |
|---|---|---|
| 2-1 Heavy Feet | A heavy plate only Milo or a big stone can hold; the big stone drops into the pit as a bridge and a weight. | Milo standing on the pit plate himself. |
| 2-2 Stone Drop | The treasure gate needs its plate held for good: Toto climbs up on Milo and opens the trapdoor under the stone, which falls onto the plate. | Milo holding the plate and being left behind. |
| 2-3 Flip Side | Two levers each flip both gates the opposite way; Milo must be on the right side before Toto flips the far one. | Toto going first and locking Milo out. |
| 2-4 Counterweight | The big stone rides the lift up with Milo; Milo then brings the lift down for Toto from the top plate. | Toto riding up first. |
| 2-5 Push Order | Stones can't be pulled. Toto hops over both stones and pushes the small one back into its hole; then Milo pushes the big one onto the heavy plate. | Milo pushing the big stone first, which shoves the small one away. |

## Chapter 3 · Outer Temple Ruins (watchmen)

| Room | The idea | The tempting wrong idea |
|---|---|---|
| 3-1 Lantern | The watchman turns around now and then: wait for his back, then Milo runs up and kicks. Toto holds the gate from the walkway. | Walking straight at him. |
| 3-2 Behind the Gate | A closed gate hides Milo; Toto opens it only when the walking watchman heads away. | Opening the gate while he faces it. |
| 3-3 The Bell | This watchman runs for his alarm bell. Toto shuts the gate in his way with the lever, Milo lets himself be seen and knocks him out at the gate, Toto opens it again. | Being seen with the bell gate open. |
| 3-4 Stone Shot | A kicked stone keeps flying off a ledge. Toto fetches the stone from the high shelf; Milo shoots it at the watchman below. | Walking down in front of him. |
| 3-5 Look Out Below | The watchman stands under the trapdoor; whoever drops in is seen. Milo pushes the big stone onto the trapdoor, Toto opens it. | Pushing the stone past the trapdoor and dropping in yourself. |

## Chapter 4 · Lost Treasure Sanctum (snakes)

| Room | The idea | The tempting wrong idea |
|---|---|---|
| 4-1 Snake Pit | A snake chases anyone it sees on its floor. Toto lures it across the trapdoor; Milo opens it from the heavy plate as the snake crosses. | Walking past the snake. |
| 4-2 Glass Cage | Snakes see through glass and weigh down plates. Toto shows himself at the window; the snake stops against the glass, on the gate's plate; Toto climbs back out of sight. | Nobody letting the snake see them. |
| 4-3 The Bait | A snake that touches a watchman scares him stiff. Toto drops onto the block behind both; the snake rushes past the watchman and stops on the trapdoor, which Milo opens. | Dropping down in front of the watchman. |
| 4-4 Stone Cold | Kicking a snake does nothing; kicking a stone at it does. Toto brings the stone down; the snake comes up to it; Milo kicks. | Kicking the snake itself. |
| 4-5 The Lost Treasure | Everything: the stone on the trapdoor knocks out the watchman, then Toto hops over the stone so the caged snake sees him and sits on the gate's plate. Pushing the stone into the cage would hide him for good. | Going down before the watchman is out. |
