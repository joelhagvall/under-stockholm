import { Object3D, Scene } from 'three';

/**
 * A scene that brings only what is shown up to date before each render. three.js composes the local and world matrix
 * of every object in a scene every frame, shown or not: with the whole network laid out that is thousands of objects in
 * hidden sections, and it took a fifth of a phone's frame. Here a hidden object's subtree is skipped and marked, so all
 * of it is brought up to date the first frame it shows again.
 *
 * So a hidden object's `matrixWorld` may be stale: read it through `getWorldPosition` and its kin, or after
 * `updateWorldMatrix(true, true)`, never straight from the matrix.
 */
export class ShownScene extends Scene {
  override updateMatrixWorld(force = false): void {
    updateShown(this, force);
  }
}

const plain = Object3D.prototype.updateMatrixWorld;

function updateShown(o: Object3D, force: boolean): void {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const children = o.children;
  for (let i = 0, n = children.length; i < n; i++) {
    const child = children[i];
    if (!child.visible) child.matrixWorldNeedsUpdate = true;
    // A camera keeps its inverse up to date in its own update: anything with its own goes through it.
    else if (child.updateMatrixWorld !== plain) child.updateMatrixWorld(force);
    else updateShown(child, force);
  }
}
