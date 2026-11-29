# The Lighthouse Keeper: the art kit (sepia 1930, rubber hose)

The climb lasts about 3 minutes, so the lighthouse is built from reusable pieces, not one big
picture. Everything sepia, thick ink outlines, film grain; the age of each piece shows the passing
of time (young at the bottom, old at the top). Generated one by one (Magnific), then cut with
`npm run art -- lighthouse`.

| # | Piece | Use | Reuse |
|---|---|---|---|
| 1 | **The keeper** (parts sheet) | the boss, singing at the top; a puppet like Miss Pirouette | all phases, intro, ending |
| 2 | **The lighthouse with a face** (whole, outside) | intro shot, phase 2 backdrop (its eyes and door-mouth react) | title card, Bijou door |
| 3 | **Inside wall, 3 ages** (young / middle / old), tileable vertically | phase 1 background, repeated floor after floor | 5 floors from 3 tiles + props |
| 4 | **Spiral stair pieces** (step, landing floor, railing) | phase 1 platforms | every floor |
| 5 | **Props for the floors** (photo frames young→faded, calendars, bottle shelf, candles, rocking chair, porthole window with sea) | dress each floor so no two look alike | mixed per floor |
| 6 | **Outside facade, 3 ages** (stripes, bricks, cracks, rust), tileable vertically, + ledges, handholds, rails, ladder | phase 2 climb | repeated up the tower |
| 7 | **The sea**: water surface strip with foam (tileable sideways) + a big breaking wave | the rising tide, wave attacks | every phase |
| 8 | **Skies**: evening, storm, night (wide, parallax) + distant ship silhouettes (several) | backgrounds, the decoy ships | all phases |
| 9 | **Hazards**: gull (3 poses), lightning bolt, foghorn blast rings, the bottle with the message | attacks and collectibles | all phases |
| 10 | **Inside the lantern dome** (a round glass room at the very top, storm and ships through the panes) + **the giant Fresnel lens** (separate, turns) + light beam | the final fight (2-3 min): the keeper stands beside the light | phase 3, ending |
| 12 | **More climb pieces** for a longer, maze-like 3-minute climb: trapdoor, hand ladder, pulley dumbwaiter lift, rope, sinking plank, side-room backdrops (bedroom, map room, pantry, radio room), window frames to go out and back in | branching paths and hidden rooms | phases 1-2 |
| 13 | **Climb enemies**: crab (walk cycle), barrel rolling, flying calendar page, jellyfish, burning oil drop | enemies on the beat | phases 1-2 |
| 11 | **The rowboat** at the rocks | the ending (he rows towards the light) | ending only |

## Painted set (art/lighthouse/sheets/20–32 → public/art/lighthouse)
Cuphead-level pass: hand-painted watercolor + ink, toned to pure sepia (`tools/art/tone_bg.py`,
`tools/art/cut_sheet.py art/lighthouse/specs/*.json`). 20 dome room · 21 keeper parts · 22 keeper heads ·
23/24 effects · 25 lamp · 28–30 inside walls (young, mid, old) · 31 storm · 32 platforms.

## Approved sketches (art/lighthouse/sketches/)
- **1. Keeper: C** (`01-keeper-c.jpg`). For the final: a much bigger head (as big as his body, like
  Miss Pirouette), the face blank (the game's face rig draws eyes, brows and mouth), a simpler boot.
- **2. Lighthouse: D** (`02-lighthouse-d.jpg`): old, bricks falling out. For the final: **the whole
  face is brick** too — only the eyes and the moustache are white (in the sketch the face is a lighter patch).
- **3. Inside walls: A** (`03-walls-a.jpg`); the lamp is a separate prop, not part of the tile.
- **4. Stairs: A** (`04-stairs-a.jpg`); final pieces in strict side view, the column in the tower's brick.
- **5. Props: B** (`05-props-b.jpg`). **6. Outside facade: B** (`06-facade-b.jpg`). **7. Sea: B** (`07-sea-b.jpg`).
- To redo in pure sepia for the final: the inside walls (piece 3 still has the old navy blue bricks).
- **Palette (decided): pure sepia, 1930.** The lighthouse comes right after Miss Pirouette (1928 black
  and white), so it is the first sepia boss: the dark navy bricks of the sketches become a **cold dark
  brown**, nearly umber; nothing outside the sepia range. Concept mock-up: `concept-climb.jpg`.
