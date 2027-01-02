/**
 * @module state/events
 * How one system tells the others what happened, without knowing who minds. `tell()` runs every listener at once, in the order
 * they were added, before it returns, so nothing moves to a later frame. Listeners are added as their module loads.
 * For what just happened; what is so for a while is a field of shared state, which whoever minds looks at.
 * Places (`at`) are in boat space.
 *
 * - `afloat`: the bodies are made, and start to settle.
 * - `knock`: a loose thing hit something: { propA, propB or null, surfaceMaterial if there is no propB, impactSpeed, localX, localY, localZ,
 *   isHeldA, isHeldB, force: heard however weak or soon }.
 * - `landed`: a loose thing came down on the deck: { prop, impulse, at }.
 * - `slam`: a door, hatch or drawer against its stop: { item, end: "close" or "open", speed, at }.
 * - `splash`: a loose thing fell in the sea: { prop, speed, at }.
 * - `sound`: something small that is only heard: { name: a row of config/oneShots.js, at, strength, prop }.
 * - `page`: a page of the notebook: { how: "open", "turn" or "drop" }.
 * - `swung`: the water in a vessel swung back, or something went into it: { vessel, hard: how far it swung, 1 is 45 degrees }.
 * - `spilled`: some of it fell on the boat, this step: { vessel, litres, fall (m), at }.
 * - `scoop`: a tin begins to pour one: { tin }; where it lands is in the tin, for as long as it falls.
 * - `sent`: the player sends a hand to another depth: { hold, to, source, now, used }. Whoever makes something else of that gesture sets `used`, and the hand stays; whoever stops it short changes `to`.
 * - `carry`: a hand is about to act on what it holds, each step: { hold, place: where it would have it, done }. Whoever moves it a way of its own sets `done`.
 * - `untied`: a knot has gone: { place, prop: the end that was tied there }.
 * - `respawn`: { prop } is about to be put back where it starts. Whoever keeps something about it forgets it.
 */

var listeners = { afloat: [], knock: [], landed: [], slam: [], splash: [], sound: [], page: [], swung: [], spilled: [], scoop: [], sent: [], carry: [], untied: [], respawn: [] };

export function listen(what, then) { listeners[what].push(then); }

export function tell(what, details) {
  var all = listeners[what];
  for (var i = 0; i < all.length; i++) all[i](details);
}
