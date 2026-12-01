import { expect, test } from 'bun:test';
import { Group, Mesh, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { ShownScene } from '../src/game/gfx/shownScene';

const worldX = (o: Object3D) => new Vector3().setFromMatrixPosition(o.matrixWorld).x;

test('a hidden subtree is left alone, and all of it comes up to date the frame it shows again', () => {
  const scene = new ShownScene();
  const section = new Group();
  const inner = new Group();
  const mesh = new Mesh();
  // A static object deep inside: its world matrix only follows its parents when they are forced down to it.
  mesh.matrixAutoUpdate = false;
  inner.add(mesh);
  section.add(inner);
  scene.add(section);
  scene.updateMatrixWorld();
  expect(worldX(mesh)).toBe(0);

  section.visible = false;
  section.position.x = 100;
  let composed = 0;
  const compose = inner.updateMatrix.bind(inner);
  inner.updateMatrix = () => { composed++; compose(); };
  scene.updateMatrixWorld();
  expect(composed).toBe(0);
  expect(worldX(mesh)).toBe(0);

  section.visible = true;
  scene.updateMatrixWorld();
  expect(composed).toBe(1);
  expect(worldX(mesh)).toBe(100);
});

test('a camera in the scene keeps its inverse, as three keeps it', () => {
  const scene = new ShownScene();
  const camera = new PerspectiveCamera();
  scene.add(camera);
  camera.position.set(3, 0, 0);
  scene.updateMatrixWorld();
  expect(new Vector3().setFromMatrixPosition(camera.matrixWorldInverse).x).toBe(-3);
});
