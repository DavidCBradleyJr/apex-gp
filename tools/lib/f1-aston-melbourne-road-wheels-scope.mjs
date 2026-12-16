import assert from 'node:assert/strict';
import {ferrariWheelMaterial,validateFerrariRoadWheels} from './f1-ferrari-road-wheel-scope.mjs';

export const astonRoadWheelMaterial='AMR26 Melbourne Pirelli tyres and CELSIUS covers';

export function validateAstonMelbourneRoadWheels(before,after) {
  const doc=structuredClone(after.doc);
  const material=doc.materials[before.doc.materials.length];
  assert.equal(material.name,astonRoadWheelMaterial);
  // The replayed Ferrari contract checks the common wheel mesh and texture layout.
  material.name=ferrariWheelMaterial;
  validateFerrariRoadWheels(before,{...after,doc});
}
