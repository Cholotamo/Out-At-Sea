/**
 * @module config/oneShots
 * Small sounds of things happening, played once by `playSound()` (`audio/impacts.js`), mostly on the event `sound` (`state/events.js`).
 * A new one is a row here. `clip`: one of `GROUPS` in impacts.js; `strength`: 0..1, `rate`, `mul`, unless who plays it says; `label`: its name
 * in `?audioDebug=1`, if not that of the row; `atDoor`: never muffled by the cabin's walls; `knock`: with the knock of the thing itself.
 */

import {
  BOOK_SHUT, GLASS_ROLL_TICK_MUL, IMPACT_BOOK_MUL, IMPACT_BOOK_RATE, LID_RATTLE, MAGNET_CLICK_MUL, MAGNET_KNOCK_MUL, TAP_CLICK
} from "./audio.js";
import { COMPASS_LID } from "./compass.js";

export var ONE_SHOTS = {
  // Two matching spots meeting, as the chair's rail under the door handle.
  magnet: { clip: "metalSmall", strength: 0.3, mul: MAGNET_CLICK_MUL, atDoor: true, knock: { strength: 0.4, mul: MAGNET_KNOCK_MUL } },
  rattle: { clip: "metalSmall", mul: MAGNET_CLICK_MUL, atDoor: true, knock: { mul: MAGNET_KNOCK_MUL } },
  lighter: { clip: "lighter" },
  // The lighter's click, pitched below it.
  compassLid: { clip: "lighter", rate: COMPASS_LID.pitch },
  burner: { clip: "burner", strength: 1 },
  tapOpen: { clip: "metalSmall", strength: 0.4, rate: TAP_CLICK.rate, mul: TAP_CLICK.mul, label: "tapLever" },
  tapShut: { clip: "metalSmall", strength: 0.4, rate: TAP_CLICK.rate * 0.9, mul: TAP_CLICK.mul, label: "tapLever" },
  // The kettle's, as it boils and as it goes back on.
  lidRattle: { clip: "metalSmall", strength: 0.2, rate: LID_RATTLE.rate, mul: LID_RATTLE.mul },
  // The notebook shut in the hand: the thump it makes when it lands, soft.
  bookShut: { clip: "thump", strength: BOOK_SHUT, rate: IMPACT_BOOK_RATE, mul: IMPACT_BOOK_MUL },
  // A rope drawn tight round something, and off it.
  knot: { clip: "thump", strength: 0.4, rate: 1.5 },
  unknot: { clip: "thump", strength: 0.25, rate: 1.8 },
  ropeCreak: { clip: "ropeCreak" },
  glassRoll: { clip: "glass", mul: GLASS_ROLL_TICK_MUL },
  slosh: { clip: "slosh" },
  spill: { clip: "spill" },
  powder: { clip: "powder", strength: 1 }
};
