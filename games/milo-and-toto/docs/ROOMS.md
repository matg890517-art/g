# Rooms (design notes)

Four chapters of five rooms. Each room teaches or combines one idea and tempts one wrong idea; `pnpm test` plays the wrong idea and checks that it does not win. The order follows the usual co-op puzzle teaching pattern (introduce one object alone, then combine it with what came before); the layouts are our own. Since 5.2.0 every room is stacked: two or three short floors, walls splitting them into compartments, the heroes starting apart and gems in side nooks. Maps and bot solves live in `tools/rooms/ch1.ts` … `ch4.ts` (play order in `tools/author.ts`).

## Chapter 1 · Jungle Edge (the basics)

| Room | Layout and idea | The tempting wrong idea |
|---|---|---|
| 1-1 Meet Up | Toto starts on the top floor, Milo on the bottom. Toto runs the top path and drops down through the low tunnel; Milo kicks the cracked wall on the bottom path. | Milo walking to the treasure without kicking. |
| 1-2 Hold the Gate | Toto comes down from the attic and lets Milo out of his room; Milo holds the treasure gate for Toto; Toto holds it from inside for Milo. | Toto walking in without holding the inside plate. |
| 1-3 Over the Wall | The way on is a floor four tiles up. Toto climbs on Milo's head, runs round the top floors and opens the gate from the far side. | Toto trying the climb alone. |
| 1-4 Trapdoor | The way down is the trapdoor and the plate downstairs is heavy: Milo stands on the trapdoor, Toto opens it, Milo holds the heavy plate so Toto can follow. | Toto going down first and stranding Milo. |
| 1-5 Kick It In | Toto pushes the stone off its shelf plate and stands there himself; Milo kicks the stone through the low tunnel onto the far plate. | Leaving the stone where it lands instead of kicking it. |

## Chapter 2 · Treetop Canopy (weight and machines)

| Room | Layout and idea | The tempting wrong idea |
|---|---|---|
| 2-1 Heavy Feet | Milo's heavy plate opens Toto's room; Toto's plate opens Milo's gate; Milo pushes the big stone down a hole onto the heavy plate that keeps the exit trapdoor open. | Milo going down without the stone. |
| 2-2 Stone Drop | Toto climbs up on Milo's head to the attic and opens the trapdoor under the stone, which falls onto the treasure plate for good. | Milo holding the treasure plate and being left behind. |
| 2-3 Flip Side | Two levers flip both gates the opposite way. Milo drops into the left room for the low lever; only Toto can climb to the high one. | Toto rushing to the treasure, leaving nobody for the high lever. |
| 2-4 Counterweight | Milo rides the lift up with the big stone while Toto holds the plate below; the stone fills the pit on the plate of the last gate; Milo works the top plate to fetch Toto. | Toto riding up first. |
| 2-5 Push Order | Toto hops the wall into the corridor and pushes the small stone into its hole; then Milo pushes the big stone onto the heavy plate. | Milo pushing the big stone first. |

## Chapter 3 · Outer Temple Ruins (watchmen)

| Room | Layout and idea | The tempting wrong idea |
|---|---|---|
| 3-1 Lantern | A turning watchman on Milo's floor: wait for his back, then kick. Toto holds the treasure gate from upstairs and comes down the back way. | Walking straight at him. |
| 3-2 Behind the Gate | Milo waits in a closet behind a gate; Toto, upstairs, opens it only when the walking watchman heads away. | Opening the gate while he faces it. |
| 3-3 The Bell | Toto shuts the bell gate with the lever upstairs; Milo lets himself be seen and knocks the watchman out at the gate; Toto opens it again. | Being seen with the bell gate open. |
| 3-4 Stone Shot | Toto pushes the stone down the hole to Milo's ledge; Milo kicks it off the ledge at the watchman below. | Dropping down in front of him. |
| 3-5 Look Out Below | The watchman stands in a pit under the trapdoor. Milo pushes the big stone onto the trapdoor, Toto opens it from upstairs; later Milo holds the ground plate so Toto can follow. | Dropping through the trapdoor yourself. |

## Chapter 4 · Lost Treasure Sanctum (snakes)

| Room | Layout and idea | The tempting wrong idea |
|---|---|---|
| 4-1 Snake Pit | Toto shows himself to the snake and climbs back up out of its sight; it stops on the trapdoor; Milo, upstairs on the heavy plate, drops it into the pit. | Walking past the snake. |
| 4-2 Glass Cage | Milo breaks the wall; Toto goes down to the window by the glass cage; the snake comes to the glass and sits on the gate's plate; Toto climbs back out. | Nobody letting the snake see them. |
| 4-3 The Bait | Toto drops onto the block behind the watchman and the snake; the snake rushes past the watchman (who faints) and stops on the trapdoor, which Milo opens from upstairs. | Dropping down in front of the watchman. |
| 4-4 Stone Cold | Toto pushes the stone down to Milo; the snake comes up to it; Milo kicks the stone. | Kicking the snake itself. |
| 4-5 The Lost Treasure | The big stone through the trapdoor knocks out the watchman; in the yard the stone hides everyone from the caged snake, so Toto hops over it to be seen and the snake sits on the gate's plate. | Going down before the watchman is out. |
