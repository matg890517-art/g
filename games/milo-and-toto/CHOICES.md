# Choices made without a requirements doc (1.0.0)

- **Start.** The owner removed the old Milo & Toto from the catalog and asked for a new one as 1.0.0. The game is new code, built around the owner's level picture and sprite sheet. Only the DareHop shell (SDK hookup, saves, test switches, build checks) is reused from the old project.
- **Art.** The sprites are cut from the owner's sheet with their white background removed. The background is the owner's level picture with the pieces that move or change taken out. So the ledges, crates, statue, ladders and portal are painted, and the game's solid shapes are placed exactly on them. Only the 10 PNGs the game draws are shipped.
- **Screen.** A 1600 × 900 world, scaled to fit the window at 16:9 (landscape).
- **Heroes.** Milo is big (jump about 58 px, walk 180 px/s) and is the only one heavy enough to push the stone. Toto is small (jump about 100 px, walk 220 px/s). Both climb ladders, and they pass through each other.
- **What the objects do in level 1.** The picture shows them but not what they do, so I chose this:
  - The red button brings out the two wooden planks while something stands on it. Milo's stone holds it down for good, or Milo can stand on it himself.
  - The key is shared by the team. With it, either hero opens the padlocked door by walking into it.
  - The laser kills on touch and is too long to jump over.
  - Walking into the lever switches the laser off for good.
  - The green portal is the exit: both heroes must stand in it.
  - The statue on the middle ledge is solid. Toto can hop it, but it is too tall for Milo.
  - The sign, plants and vines are decoration.
- **Lever position.** In the picture the lever stands on the low ground inside the laser's reach. It is moved a little right, onto the portal bank, so that it can be reached from the far side and the laser can run all the way to the bank. A short laser would let Toto leap past it from the middle ledge.
- **Losing.** Touching the laser ends the try ("Zapped!", Try again). Nothing else can hurt you.
- **Score.** 100 for clearing the level + 25 per star, reported with the round end.
- **Saves.** Key `milo-toto.v1`, best stars per level; merged on conflicts.
- **Coins.** None.
- **Sound.** Short sounds made in code. Silent while muted or paused.
