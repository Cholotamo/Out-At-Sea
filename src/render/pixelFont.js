/**
 * @module render/pixelFont
 * A 5x7 pixel font for text drawn dot for dot on the 240-line picture: five columns
 * a sign, lowest bit on top. Only the figures, for the numbers of the notebook's pages.
 */
var ROWS = {
  "0": "3E5149453E", "1": "427F40", "2": "7249494946", "3": "2141494D33", "4": "1814127F10",
  "5": "2745454539", "6": "3C4A494931", "7": "4121110907", "8": "3649494936", "9": "464949291E"
};

/** The columns of a sign, or null. */
export function glyph(ch) {
  var hex = ROWS[ch], out = [];
  if (!hex) return null;
  for (var i = 0; i < hex.length; i += 2) out.push(parseInt(hex.substr(i, 2), 16));
  return out;
}
