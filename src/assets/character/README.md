# Character textures

What the player's character model wears (`src/character/deckhand.js`), one PNG per texture slot. Open one in
any pixel editor, repaint it at the same size, then `npm run build`. Positions are in pixels from the top left.

To add a second texture for a slot, save it here and name it in `TEXTURES` in `src/character/textures.js`.

Around the body and limbs a texture runs from the middle of the back, over the character's right side, to the front
in the middle, and on over the left side. So the front reads the right way round, as if you stood facing it.

| File | Size | Where things are |
|---|---|---|
| `face.png` | 128 × 128 | 0–112 down: the face, ear to ear, hairline at about 22, eyes at 57, mouth at 91; the nose lies on it where it is painted. Below: plain skin for neck, ears and hands |
| `hair.png` | 64 × 64 | Crown at the top, ends at the bottom; mirrored left and right, the back of the head at the left edge |
| `jacket.png` | 128 × 128 | 0–56 down: chest and back, zip at 64 across. 56–84: below the waist, pockets, hem. Then left to right: upper sleeve (0–56), lower sleeve (56–112), collar (112–128, 84–106) and high-neck (112–128, 106–128) |
| `trousers.png` | 64 × 64 | Top half: thigh. Bottom half: shin and hem. Both legs share it, mirrored |
| `boots.png` | 64 × 64 | Shaft at the top, sole from 53 down. Both boots share it, mirrored |

All were drawn for this game. The face is pixel art, not a photo.
