# Puffling Pop: art for the animated characters (parts sheets)

Goal: Mama and the puffling in separate parts, so the game can move each part: wings flap, eyes blink, head tilts, feet waddle.
Code: `src/game/characters.ts` (to be written once the art is in). Cut with `tools/prep_art.py`.

## How to make the art (ChatGPT)

1. Use the same ChatGPT chat as the glossy art pack, or start a new one and **attach** the approved picture: `public/art/mama.png` for Mama, `public/art/puffling.png` for the puffling.
2. Make the images in this order: **R1** → **R2** → **R3**, then **P1** → **P2** → **P3** → **P4**. For R2/R3, also attach your R1 image; for P2/P3, attach P1. Then the parts come out at the same size as the full pose.
3. Every image needs a **real transparent background**: no checkerboard, no white, no shadow on the ground. If ChatGPT paints a checkerboard, say "the background must be truly transparent (alpha), not a drawn checkerboard".
4. Save each one under the file name shown, in one folder `rig/`, zip it, and give me the zip.

What I check when the art comes in: same style and colours as the approved art; parts at the same size as the full pose; nothing missing where parts overlap (for example, the body must be finished under the wing).

---

## Mama

### R1: full pose for lining up the parts → `rig/mama-pose.png`
```
Same character as the attached image (Mama puffin, glossy cute 3D cartoon style, same colours, same proportions, same face).
Draw her standing straight, facing three-quarters to the right, exactly like the attached image, BUT with both wings held slightly away from the body so no wing covers the belly, and both feet clearly apart.
Eyes open, beak closed in a gentle smile.
Single character, centered, full body, 1024x1536, transparent background (real alpha), no shadow, no text.
```

### R2: body parts sheet → `rig/mama-parts.png`
```
Using the attached pose image of this exact character, make a "parts sheet" for 2D cut-out animation.
Same style, same colours, same size as in the pose image (do not rescale any part). Lay the parts out in a grid with clear empty space between them, on a transparent background (real alpha), no labels, no shadows:
1. HEAD with the closed smiling beak and open eyes; the bottom edge of the neck extended a little so it can overlap the body.
2. BODY without head, without wings, without feet: belly and back complete, the neck top extended a little, the shoulders fully painted where the wings would cover them.
3. LEFT WING (the far wing) alone, complete, with its shoulder end rounded so it can tuck behind the body.
4. RIGHT WING (the near wing) alone, complete, with its shoulder end rounded.
5. LEFT FOOT alone (orange webbed foot with a short leg stump).
6. RIGHT FOOT alone.
1536x1536.
```

### R3: face parts sheet → `rig/mama-face.png`
```
Using the attached pose image of this exact character, make a sheet of FACE OVERLAY parts for 2D animation, drawn at exactly the same size as on the pose image, so each part can be placed on top of the head.
Same style and colours. Grid with clear empty space between parts, transparent background (real alpha), no labels:
1. CLOSED EYE (blink): the eye area painted shut with a curved eyelid line and lashes, covering the whole open eye.
2. HAPPY EYE: closed upward arch "^" eye (laughing).
3. SAD EYE: open eye looking down with a worried brow above it.
4. BEAK OPEN WIDE (cheering, tongue visible).
5. BEAK SAD (closed, corners turned down).
6. BEAK CLOSED SMILE (same as on the pose image).
1536x1024.
```

---

## Puffling (baby)

### P1: full pose → `rig/puff-pose.png`
```
Same character as the attached image (baby puffin "puffling", fluffy grey down, glossy cute 3D cartoon style, same colours, same face).
Draw it sitting upright, facing the viewer, both little wings held slightly away from the body, both feet in front, eyes open and curious, beak closed.
Single character, centered, full body, 1024x1024, transparent background (real alpha), no shadow, no text.
```

### P2: body parts sheet → `rig/puff-parts.png`
```
Using the attached pose image of this exact character, make a "parts sheet" for 2D cut-out animation.
Same style, colours and size as in the pose image (do not rescale). Grid with clear empty space between parts, transparent background (real alpha), no labels, no shadows:
1. BODY AND HEAD as one round fluffy piece with eyes open and beak closed, WITHOUT wings and WITHOUT feet; the sides fully painted where the wings would cover them.
2. LEFT WING alone, complete, the shoulder end rounded.
3. RIGHT WING alone, complete, the shoulder end rounded.
4. LEFT FOOT alone.
5. RIGHT FOOT alone.
6. THE HEAD TUFT (the little fluffy hair on top) alone.
1536x1024.
```

### P3: face parts sheet → `rig/puff-face.png`
```
Using the attached pose image of this exact character, make a sheet of FACE OVERLAY parts for 2D animation, at exactly the same size as on the pose image.
Same style and colours. Grid with clear empty space between parts, transparent background (real alpha), no labels:
1. CLOSED EYE (blink), covering the whole open eye.
2. HAPPY EYE: closed upward arch "^".
3. SCARED EYE: big open eye with a worried brow and a small shine.
4. BEAK OPEN (cheeping happily).
5. BEAK SCARED (small, open "o" shape).
6. BEAK CLOSED (same as on the pose image).
1536x1024.
```

### P4: empty bubble → `rig/bubble-empty.png`
```
Same clear glossy soap bubble as the attached image (the trapped puffling bubble), but EMPTY: no character inside, just the clear bubble with its rainbow rim and shine, so a character can be placed inside it.
Centered, 1024x1024, transparent background (real alpha) everywhere outside the bubble and see-through inside it, no shadow.
```
(For P4, attach `public/art/trapped.png`.)

---

## Movements the game will use these parts for

| Character | Movement | Parts used |
|---|---|---|
| Mama | Breathing, blinking every 2–5 s | body, head, closed eye |
| Mama | Looking toward the aim | head tilts left or right |
| Mama | Shooting | whole body bobs, near wing flicks |
| Mama | Puffling freed / win | wings flap, hop, happy eyes, beak open wide |
| Mama | Lose | head droops, sad eyes, sad beak, wings hang |
| Puffling | Trapped in the bubble: wriggle, blink, knock on the bubble, scared when a bubble lands next to it | parts set inside the empty bubble, scared eye, scared beak |
| Puffling | Freed: pops out, flaps to Mama, lands, hug | wings flap fast, feet dangle, happy eye, open beak |
