/**
 * @module config/floating
 * What things are made of, and so whether they float (`physics/floating.js`, docs/floating.md). Nothing is marked as floating: a thing takes the
 * room of its mass / its density, plus the air shut inside it, and floats if that much water weighs more than it does.
 *
 * Adding an object: `registerProp()` asks for `material` in its tuning, one of `MATERIALS`, and the game does not start without it.
 * - Of one stuff: that. Of several: add an entry with the density of the whole, not of its heaviest part.
 * - Hollow and shut: also `air`, the litres in it. Hollow and open: a vessel (`config/vessels.js`); its hollow is counted there.
 * - Check: mass / density, in litres, is no more than the size it is drawn at. If it is, the mass or the material is wrong.
 * For instance a corked empty bottle of 0.4 kg: glass 2.5 is 0.16 l of glass, and with `air: 0.7` it takes 0.86 l, so it floats a little under half deep.
 * Then say what you expect of it in `tests/floating.mjs`, which goes through every object.
 */

/** kg per litre. */
export var MATERIALS = {
  feathers: 0.1,
  pine: 0.5,
  oak: 0.7,
  hemp: 1.25,                 // wet: it sinks, but slowly
  paper: 0.8,
  "powder in a tin": 0.6,     // shut tight, with the air between the grains
  "food in a tin": 1.15,
  "oil in glass": 1.25,
  "steel and resin": 2.4,
  "steel and glass": 4,
  iron: 7.2,
  steel: 7.8,
  brass: 8.5,
  body: 0.85                  // the figure, in its clothes
};
export var SEA_DENSITY = 1.025;

/** `drag`: how soon the water takes a thing along (1/s), and `spin`: stills its turning, both when it pushes aside its own weight in water. `slam`: its resistance to something fast (the drag coefficient); `heavy`: no push is more than so many times its weight. */
export var FLOAT = { drag: 3.8, spin: 5, slam: 1, heavy: 6 };
/** Lost in the sea it is back aboard after so long afloat, or so long after it went under, s. */
export var LOST = { afloat: 15, sunk: 2 };
