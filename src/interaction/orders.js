/**
 * @module interaction/orders
 * A lone tap on the figure with empty hands: come here, and again: stay there.
 * It reaches much further than a hand does, but not through solid boat.
 */

import { FIGURE_WALK } from "../config/figure.js";
import { handState } from "../state/hands.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { allInteractables } from "../world/interactables.js";
import { orderFigure } from "../physics/figure/index.js";
import { eyePos } from "../player/eyes.js";
import { grabOccluded, raycaster } from "./grab.js";

/** Is the figure the first thing seen at this spot, or within a fingertip of it? */
export function figureAt(ndcX, ndcY) {
  var dx = 24 / (window.innerWidth / 2), dy = 24 / (window.innerHeight / 2);
  return [[0, 0], [dx, 0], [-dx, 0], [0, dy], [0, -dy]].some(function (off) {
    raycaster.setFromCamera({ x: ndcX + off[0], y: ndcY + off[1] }, sceneState.camera);
    raycaster.far = FIGURE_WALK.tapReach;
    var hit = raycaster.intersectObjects(allInteractables().map(function (p) { return p.group; }), true)[0];
    var prop = hit && hit.object.userData.prop;
    return !!(prop && prop.figure) && !grabOccluded(eyePos().distanceTo(hit.point));
  });
}

/** Give the order if the tap was one. */
export function orderAt(ndcX, ndcY) {
  var figure = worldState.figure;
  if (!figure || handState.hands[-1] || handState.hands[1] || !figureAt(ndcX, ndcY)) return false;
  orderFigure(figure, !figure.order);
  return true;
}
